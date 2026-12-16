/**
 * 期权关键位（主图）。
 *
 * 画三条水位：近月 Gamma 翻转、近月 Call 墙、近月 Put 墙；墙位主口径是 OI 集中度，
 * 可开关叠加 OI×Γ 加权墙位与全链翻转参考线。数据来自宿主预取的 `option` 快照，
 * 不在这里取数；快照只覆盖最近窗口，更早的 bar 留空。
 *
 * 画法：关键位是水位不是趋势，一律阶梯线；换代阈值 0.15% 过滤逐分钟漂移；
 * 价签与「今天到期」提示写在末根右侧的空白槽位；超出波动率带宽的价位不画线，
 * 但末根价签仍显示真实价格与偏离距离。
 */
/** 只画最近多少天的关键位；更早的历史不画。 */
const RECENT_DAYS = 30
/** 一天的毫秒数。 */
const DAY_MS = 86_400_000
/** 换代阈值：相对变化超过 0.15% 才算一次换代，与面板同口径。 */
const GENERATION_TOLERANCE = 0.0015
/** 翻转位带宽下限与波动倍数；与面板 option-flip 同口径。 */
const FLIP_BAND_RATIO = 0.1
const WALL_BAND_RATIO = 0.15
const FLIP_BAND_MIN_PCT = 8
const FLIP_BAND_SIGMA = 2
/** 价签相对末根右移的槽位数，避免压在 K 线上。 */
const PRICE_TAG_OFFSET_BARS = 2

/** 参与画图的序列键；键名同时用作 Plot id。 */
type SeriesKey = 'flip' | 'allFlip' | 'callWall' | 'putWall'
const SERIES_KEYS: readonly SeriesKey[] = ['flip', 'allFlip', 'callWall', 'putWall']

/** 一个关键位的换代点：从 at 起取 value；value 为 null 表示断开。 */
interface Step {
  readonly at: number
  readonly value: number | null
}

/** 颜色名到绘图颜色的映射；未知值落到 fallback，不画透明线。 */
function pickColor(name: string, fallback: Color): Color {
  if (name === 'purple') return Color.purple
  if (name === 'green') return Color.green
  if (name === 'red') return Color.red
  if (name === 'orange') return Color.orange
  if (name === 'teal') return Color.teal
  if (name === 'gray') return Color.gray
  return fallback
}

/** 价格在现价带宽内才返回，否则留空；现价缺失按不可画处理。 */
function withinBand(price: number | null, spot: number, ratio: number): number | null {
  if (price === null || !Number.isFinite(price)) return null
  if (!Number.isFinite(spot) || spot <= 0) return null
  return Math.abs((price - spot) / spot) > ratio ? null : price
}

/** 按波动率推算的翻转位带宽：高波动期固定 10% 太窄，会天天抖。 */
function flipBandPct(atmIv: number | null, dteDays: number): number {
  if (atmIv === null || !Number.isFinite(atmIv) || atmIv <= 0) return FLIP_BAND_MIN_PCT
  const years = dteDays > 0 ? dteDays / 365 : 0
  const expectedMovePct = (atmIv / 100) * Math.sqrt(years) * 100
  return Math.max(FLIP_BAND_MIN_PCT, FLIP_BAND_SIGMA * expectedMovePct)
}

/** 一行快照对应的翻转位带宽。 */
function flipBand(row: OptionMetricsRow): number {
  return flipBandPct(row.atmIv, row.dte)
}

/** 关键位读取口径：缺失、非有限值或超出带宽一律返回 null。 */
const SERIES_READERS: Record<SeriesKey, (row: OptionMetricsRow) => number | null> = {
  flip: (row) => withinBand(row.gammaFlip, row.underlyingPrice, flipBand(row)),
  allFlip: (row) => withinBand(row.allExpiriesGammaFlip, row.underlyingPrice, flipBand(row)),
  callWall: (row) => withinBand(row.callWall, row.underlyingPrice, WALL_BAND_RATIO),
  putWall: (row) => withinBand(row.putWall, row.underlyingPrice, WALL_BAND_RATIO),
}

/** OI×Γ 加权墙位的读取口径。 */
const GAMMA_READERS: Record<'callWall' | 'putWall', (row: OptionMetricsRow) => number | null> = {
  callWall: (row) => withinBand(row.callGammaWall, row.underlyingPrice, WALL_BAND_RATIO),
  putWall: (row) => withinBand(row.putGammaWall, row.underlyingPrice, WALL_BAND_RATIO),
}

/** 本次快照的指标行；没有期权能力或没有数据时为空数组。 */
function metricsRows(): readonly OptionMetricsRow[] {
  return option === null ? [] : option.metrics
}

/** 最新一行；空快照返回 null。 */
function latestRow(): OptionMetricsRow | null {
  const rows = metricsRows()
  return rows.length === 0 ? null : rows[rows.length - 1]!
}

/** 逐快照压成换代序列：首个有效值无条件记录，之后只有超过阈值才算换代。 */
function generations(
  rows: readonly OptionMetricsRow[],
  read: (row: OptionMetricsRow) => number | null,
): Step[] {
  const steps: Step[] = []
  let last: number | null = null
  for (const row of rows) {
    const value = read(row)
    if (value === null || !Number.isFinite(value)) {
      if (last !== null) {
        steps.push({ at: row.capturedAt, value: null })
        last = null
      }
      continue
    }
    if (last === null || Math.abs(value - last) > GENERATION_TOLERANCE * Math.abs(last)) {
      steps.push({ at: row.capturedAt, value })
      last = value
    }
  }
  return steps
}

let cachedStamp = -1
let cachedSteps: Record<SeriesKey, Step[]> | null = null

/** 取本次运行的换代序列；快照身份不变时复用。 */
function series(): Record<SeriesKey, Step[]> {
  const rows = metricsRows()
  const stamp = rows.length === 0 ? -1 : rows[rows.length - 1]!.capturedAt
  if (cachedSteps !== null && stamp === cachedStamp) return cachedSteps
  cachedStamp = stamp
  const built: Record<SeriesKey, Step[]> = { flip: [], allFlip: [], callWall: [], putWall: [] }
  for (const key of SERIES_KEYS) built[key] = generations(rows, SERIES_READERS[key])
  cachedSteps = built
  return built
}

let cachedGammaSteps: { callWall: Step[]; putWall: Step[] } | null = null
let cachedGammaStamp = -1

/** Γ 加权墙位序列；只有开关打开时才取。 */
function gammaSeries(): { callWall: Step[]; putWall: Step[] } {
  const rows = metricsRows()
  const stamp = rows.length === 0 ? -1 : rows[rows.length - 1]!.capturedAt
  if (cachedGammaSteps !== null && stamp === cachedGammaStamp) return cachedGammaSteps
  cachedGammaStamp = stamp
  cachedGammaSteps = {
    callWall: generations(rows, GAMMA_READERS.callWall),
    putWall: generations(rows, GAMMA_READERS.putWall),
  }
  return cachedGammaSteps
}

/** 二分查找时刻严格早于 limit 的最近一代；没有更早的换代时返回 null。 */
function valueAt(steps: readonly Step[], limit: number): number | null {
  let low = 0
  let high = steps.length - 1
  let found = -1
  while (low <= high) {
    const middle = (low + high) >> 1
    const step = steps[middle]
    if (step !== undefined && step.at < limit) {
      found = middle
      low = middle + 1
    } else {
      high = middle - 1
    }
  }
  return found < 0 ? null : (steps[found]?.value ?? null)
}

/** 可画的价格；缺失与非有限值一律留空。 */
function price(value: number | null): number | null {
  return value !== null && Number.isFinite(value) ? value : null
}

/** 小数位：按最小报价单位推断；没给精度时退回两位。 */
function tickDecimals(tick: number): number {
  if (!Number.isFinite(tick) || tick <= 0) return 2
  const [mantissa = '', exponent = '0'] = String(tick).split('e')
  const fraction = mantissa.split('.')[1]?.length ?? 0
  return Math.min(8, Math.max(0, fraction - Number(exponent)))
}

/** 按品种精度格式化价格，去掉末尾多余的 0。 */
function formatPrice(value: number): string {
  const decimals = tickDecimals(syminfo.mintick)
  const text = value.toFixed(decimals)
  return decimals === 0 ? text : text.replace(/\.?0+$/, '')
}

/** 末根标签集合；每根 bar 先清后建，回滚重算不留残影。 */
let tags: LabelRef[] = []
/** 已写价签的价格，供到期提示避让。 */
const tagPrices: number[] = []

/** 同显示价格的待落价签分组；同组名称合并为一条标签，避免同价重叠。 */
interface TagGroup {
  readonly value: number
  readonly priceText: string
  readonly names: string[]
  readonly color: Color | (string & {})
}
let tagGroups: TagGroup[] = []

function clearTags(): void {
  for (const id of tags) label.delete(id)
  tags = []
  tagPrices.length = 0
  tagGroups = []
}

/** 在价格处登记一行左对齐价签；同显示价格的名称合并为一条。 */
function addTag(value: number | null, name: string, color: Color | (string & {})): void {
  const target = price(value)
  if (target === null) return
  const priceText = formatPrice(target)
  const existing = tagGroups.find((group) => group.priceText === priceText)
  if (existing !== undefined) {
    existing.names.push(name)
    return
  }
  tagGroups.push({ value: target, priceText, names: [name], color })
}

/** 把同价分组落成末根价签；每个显示价只创建一个标签，多个名称用斜杠合并。 */
function flushTags(): void {
  for (const group of tagGroups) {
    tagPrices.push(group.value)
    tags.push(
      label.new({
        x: barIndex + PRICE_TAG_OFFSET_BARS,
        y: group.value,
        text: `${group.names.join(' / ')} ${group.priceText}`,
        color: group.color,
        size: 11,
        align: 'left',
      }),
    )
  }
  tagGroups = []
}

/** 在末根右侧写提示文字，往较空的一侧避让价签。 */
function addNotice(text: string, color: Color): void {
  const base = close[0]
  const above = tagPrices.filter((value) => value > base).length
  const below = tagPrices.filter((value) => value < base).length
  tags.push(
    label.new({
      x: barIndex + PRICE_TAG_OFFSET_BARS,
      y: base,
      text,
      color,
      size: 11,
      align: 'left',
      offsetY: below <= above ? -32 : 14,
    }),
  )
}

defineIndicator({
  version: 2,
  name: 'OptionLevels',
  title: '期权关键位（主图）',
  info: '近月 Gamma 翻转、近月 Call 墙与 Put 墙，墙位默认按 OI 口径，可开关叠加 Γ 加权墙位与全链翻转。三条都按阶梯线画，相对变化超过 0.15% 才算换代；超波动率带宽的价位不画线，末根价签仍显示真实价格与偏离距离。数据由宿主注入的 option 快照提供（BTCUSDT→BTC），没有映射或取不到数据时画空。',
  position: Position.main,
  option: true,
  maxLabelsCount: 8,
  onBar() {
    const showFlip = input.bool(true, { title: '显示翻转位' })
    const showAllFlip = input.bool(true, { title: '显示全链翻转（虚线）' })
    const showCallWall = input.bool(true, { title: '显示 Call 墙' })
    const showPutWall = input.bool(true, { title: '显示 Put 墙' })
    const showGammaWalls = input.bool(false, { title: '叠加 Γ 加权墙位' })
    const flipColorName = input.string('purple', {
      title: '翻转位颜色',
      options: [
        { value: 'purple', label: '紫' },
        { value: 'green', label: '绿' },
        { value: 'red', label: '红' },
        { value: 'orange', label: '橙' },
        { value: 'teal', label: '青' },
        { value: 'gray', label: '灰' },
      ],
    })
    const callWallColorName = input.string('green', {
      title: 'Call 墙颜色',
      options: [
        { value: 'purple', label: '紫' },
        { value: 'green', label: '绿' },
        { value: 'red', label: '红' },
        { value: 'orange', label: '橙' },
        { value: 'teal', label: '青' },
        { value: 'gray', label: '灰' },
      ],
    })
    const putWallColorName = input.string('red', {
      title: 'Put 墙颜色',
      options: [
        { value: 'purple', label: '紫' },
        { value: 'green', label: '绿' },
        { value: 'red', label: '红' },
        { value: 'orange', label: '橙' },
        { value: 'teal', label: '青' },
        { value: 'gray', label: '灰' },
      ],
    })
    const flipColor = pickColor(flipColorName, Color.purple)
    const callWallColor = pickColor(callWallColorName, Color.green)
    const putWallColor = pickColor(putWallColorName, Color.red)

    const barTime = time[0]
    // 采集发生在 bar 之内：按 bar 的收盘时刻取，当前 bar 才拿得到本周期内的换代。
    const barEnd = barTime + timeframe.inSeconds() * 1000
    const latest = latestRow()
    const steps = series()
    const aggregateStart =
      latest === null ? Number.POSITIVE_INFINITY : latest.capturedAt - RECENT_DAYS * DAY_MS
    const inWindow = latest !== null && barEnd >= aggregateStart
    const at = (key: SeriesKey): number | null => (inWindow ? valueAt(steps[key], barEnd) : null)

    const flip = showFlip ? price(at('flip')) : null
    const allFlip = showAllFlip ? price(at('allFlip')) : null
    const callWall = showCallWall ? price(at('callWall')) : null
    const putWall = showPutWall ? price(at('putWall')) : null
    const gamma = showGammaWalls ? gammaSeries() : null
    const atGamma = (key: 'callWall' | 'putWall'): number | null =>
      inWindow && gamma !== null ? valueAt(gamma[key], barEnd) : null
    const gammaCallWall = showCallWall ? price(atGamma('callWall')) : null
    const gammaPutWall = showPutWall ? price(atGamma('putWall')) : null

    plot.StepLine(flip, 'flip', {
      label: 'Gamma 翻转',
      color: flipColor,
      dash: [6, 4],
      format: Format.mintick,
    })
    plot.StepLine(allFlip, 'all-flip', {
      label: '全链翻转',
      color: Color.purple + '80',
      dash: [2, 4],
      format: Format.mintick,
    })
    plot.StepLine(callWall, 'call-wall', {
      label: 'Call 墙',
      color: callWallColor,
      format: Format.mintick,
    })
    plot.StepLine(putWall, 'put-wall', {
      label: 'Put 墙',
      color: putWallColor,
      format: Format.mintick,
    })
    plot.StepLine(gammaCallWall, 'call-wall-gamma', {
      label: 'Call 墙（Γ 加权）',
      color: Color.green + '80',
      dash: [2, 3],
      format: Format.mintick,
    })
    plot.StepLine(gammaPutWall, 'put-wall-gamma', {
      label: 'Put 墙（Γ 加权）',
      color: Color.red + '80',
      dash: [2, 3],
      format: Format.mintick,
    })

    // 价签只在末根出现，避免每根 bar 都堆一列数值。
    clearTags()
    if (!barstate.isLast) return
    if (showCallWall) addTag(callWall, 'Call 墙', callWallColor)
    if (showPutWall) addTag(putWall, 'Put 墙', putWallColor)
    if (showCallWall) addTag(gammaCallWall, 'Call 墙（Γ 加权）', Color.green + '80')
    if (showPutWall) addTag(gammaPutWall, 'Put 墙（Γ 加权）', Color.red + '80')
    if (showFlip) addTag(flip, 'Gamma 翻转', flipColor)
    if (showAllFlip && latest !== null) {
      const rawFlip = latest.allExpiriesGammaFlip
      const distancePct =
        rawFlip === null
          ? null
          : ((rawFlip - latest.underlyingPrice) / latest.underlyingPrice) * 100
      const inBand = distancePct !== null && Math.abs(distancePct) <= flipBand(latest)
      const suffix =
        inBand || distancePct === null
          ? ''
          : '（窗外 ' + (distancePct >= 0 ? '+' : '') + distancePct.toFixed(1) + '%）'
      addTag(rawFlip, '全链翻转' + suffix, inBand ? Color.purple + '80' : Color.gray)
    }
    flushTags()
    if (latest !== null && latest.dte < 1) {
      addNotice(
        `期权 ${latest.expiry} 今天到期（DTE ${latest.dte.toFixed(2)}）`,
        Color.gray,
      )
    }
  },
})
