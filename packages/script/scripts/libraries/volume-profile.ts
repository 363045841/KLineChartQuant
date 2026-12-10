/** SVP/PVP共享脚本库：分段、成交量分箱、价值区及公共box/line输出；宿主不包含指标算法。 */
type ProfileBar = {
  time: number
  end: number
  open: number
  high: number
  low: number
  close: number
  volume: number
  key: number
}
type ProfileConfig = {
  rows: number
  area: number
  width: number
  side: string
  mode: string
  showPoc: boolean
  /**
   * POC 线末端的文字标签；为空时不画。用于区分周线/月线等阶段单位。
   *
   * offsetMs 是相对阶段末端的偏移量。调用方按主图 K 线根数换算成时间：
   * 文字在屏幕上的宽度相对 K 线密度稳定，按阶段百分比算会随阶段长短漂移
   * （同一句「周线POC」在 15m 图上要 50 多根，在日线图上不到 1 根）。
   */
  pocLabel?: { readonly text: string; readonly offsetMs: number }
  showVah: boolean
  showVal: boolean
  extendPoc: boolean
  extendVah: boolean
  extendVal: boolean
  /**
   * 活动期（正在形成的阶段）的 POC/VAH/VAL 是否单独画成实时线。
   *
   * 与 showPoc/showVah/showVal 的区别：那三个控制静态分布里的线，
   * 这三个只画活动期的实时值，即使静态线关掉也能单独看当前分布的关键价位。
   */
  developingPoc?: boolean
  developingVah?: boolean
  developingVal?: boolean
  /** 每行 tick 数；给出时按 tick 计算行数，忽略 rows。 */
  rowTicks?: number
  /** 最小报价单位；与 rowTicks 配合把价格区间换算成行数。 */
  tickSize?: number
  count: number
  keep: number
}

/** 逐bar收集的输入只保留数据；库状态参与会话检查点，同 bar 重算可恢复。 */
let profileBars: ProfileBar[] = []
/** 自然期分组；collectProfile 增量维护，render 不再每根 bar 重建。 */
let stageGroups: ProfileBar[][] = []

/** 从明细数组重建自然期分组；仅在同 bar 撤销或裁剪后使用。 */
/**
 * 按阶段 key 分组，返回按 key 升序排列的阶段列表。
 *
 * 明细不保证按时间到达：增量执行、回滚历史与重复计算都会打乱顺序。
 * 因此按 key 归组而不是按相邻段切分，避免同一阶段被拆成多段、旧阶段挤掉新阶段。
 *
 * @param bars 明细
 * @returns 按 key 升序的阶段数组
 */
function buildGroups(bars: readonly ProfileBar[]): ProfileBar[][] {
  const byKey = new Map<number, ProfileBar[]>()
  for (const bar of bars) {
    const group = byKey.get(bar.key)
    if (group) group.push(bar)
    else byKey.set(bar.key, [bar])
  }
  return [...byKey.keys()]
    .sort((left, right) => left - right)
    .map((key) => {
      const group = byKey.get(key)!
      group.sort((left, right) => left.time - right.time)
      return group
    })
}

/** 追加已按主图bar分组的低周期明细；cutoff 为当前主图 bar 起点，同 bar 重算先撤销旧明细。 */
function collectProfile(
  times: readonly number[],
  ends: readonly number[],
  opens: readonly number[],
  highs: readonly number[],
  lows: readonly number[],
  closes: readonly number[],
  volumes: readonly number[],
  keys: readonly number[],
  cutoff: number,
): void {
  if (Number.isFinite(cutoff)) {
    let keep = profileBars.length
    while (keep > 0 && profileBars[keep - 1]!.time >= cutoff) keep--
    if (keep !== profileBars.length) {
      profileBars.length = keep
      stageGroups = buildGroups(profileBars)
    }
  }
  for (let i = 0; i < times.length; i++) {
    if (!Number.isFinite(keys[i])) continue
    const bar: ProfileBar = {
      time: times[i]!,
      end: ends[i]!,
      open: opens[i]!,
      high: highs[i]!,
      low: lows[i]!,
      close: closes[i]!,
      volume: volumes[i]!,
      key: keys[i]!,
    }
    profileBars.push(bar)
    const group = stageGroups[stageGroups.length - 1]
    if (!group || group[0]!.key !== bar.key) stageGroups.push([bar])
    else group.push(bar)
  }
}

/** 一段的聚合结果；单价成交落入最高桶时也要保留总量。 */
/**
 * 取当前阶段的行数预览值：按 tick 布局时先用保留期的价格区间估算。
 *
 * 真正的行数在每个阶段内部按该阶段自己的高低价换算，这里只用于绘图预算上限。
 *
 * @param rowTicks 每行 tick 数
 * @param tickSize 最小报价单位
 * @returns 估算行数
 */
function resolveTickRows(rowTicks: number, tickSize?: number): number {
  if (tickSize === undefined || tickSize <= 0) return 200
  return Math.max(1, Math.min(4000, Math.round(100 / (rowTicks * tickSize))))
}

function buildProfile(
  bars: readonly ProfileBar[],
  requestedRows: number,
  area: number,
  rowTicks?: number,
  tickSize?: number,
) {
  let bottom = Infinity
  let top = -Infinity
  for (const bar of bars) {
    bottom = Math.min(bottom, bar.low)
    top = Math.max(top, bar.high)
  }
  if (!(top > bottom)) return undefined
  // 行布局按 tick 给定时，行数由价格区间与每行 tick 数换算；上限仍由绘图预算控制。
  const rows =
    rowTicks !== undefined && rowTicks > 0 && tickSize !== undefined && tickSize > 0
      ? Math.max(1, Math.min(4000, Math.round((top - bottom) / (rowTicks * tickSize))))
      : requestedRows
  const step = (top - bottom) / rows
  const up = new Array<number>(rows).fill(0)
  const down = new Array<number>(rows).fill(0)
  for (const bar of bars) {
    if (!Number.isFinite(bar.volume) || bar.volume <= 0) continue
    const output = bar.close >= bar.open ? up : down
    const span = bar.high - bar.low
    if (span <= 0) {
      output[Math.min(rows - 1, Math.max(0, Math.floor((bar.close - bottom) / step)))]! +=
        bar.volume
      continue
    }
    const first = Math.max(0, Math.floor((bar.low - bottom) / step))
    const last = Math.min(rows - 1, Math.floor((bar.high - bottom) / step))
    for (let row = first; row <= last; row++) {
      const overlap = Math.max(
        0,
        Math.min(bar.high, bottom + (row + 1) * step) - Math.max(bar.low, bottom + row * step),
      )
      output[row]! += (bar.volume * overlap) / span
    }
  }
  const totals = up.map((amount, i) => amount + down[i]!)
  const total = totals.reduce((sum, amount) => sum + amount, 0)
  if (!(total > 0)) return undefined
  let poc = 0
  for (let i = 1; i < rows; i++) if (totals[i]! > totals[poc]!) poc = i
  let lo = poc
  let hi = poc
  let covered = totals[poc]!
  while (covered < (total * area) / 100 && (lo > 0 || hi < rows - 1)) {
    const upper = (totals[hi + 1] ?? 0) + (totals[hi + 2] ?? 0)
    const lower = (totals[lo - 1] ?? 0) + (totals[lo - 2] ?? 0)
    // 空桶不代表分布结束；跨过它们才能达到目标覆盖率。
    const upward = lo === 0 || (hi < rows - 1 && upper >= lower)
    const boundary = upward ? Math.min(rows - 1, hi + 2) : Math.max(0, lo - 2)
    if (upward) {
      for (let i = hi + 1; i <= boundary; i++) covered += totals[i]!
      hi = boundary
    } else {
      for (let i = lo - 1; i >= boundary; i--) covered += totals[i]!
      lo = boundary
    }
  }
  return {
    bottom,
    top,
    step,
    up,
    down,
    totals,
    poc,
    lo,
    hi,
    maximum: Math.max(...totals),
    maxDelta: Math.max(...up.map((value, i) => Math.abs(value - down[i]!))),
  }
}

/** 绘图引用只保留稳定 id，阶段裁剪时用于精确删除。 */
type ProfileRef = { readonly id: string }

/** 用时间坐标输出无边框横条；小数宽度只在最后转换成整数毫秒。 */
function profileBox(
  left: number,
  right: number,
  bottom: number,
  top: number,
  color: string,
): ProfileRef | undefined {
  if (!(right > left)) return undefined
  return box.new({
    left: Math.round(left),
    right: Math.round(right),
    top,
    bottom,
    xloc: xloc.barTime,
    borderWidth: 0,
    borderColor: color,
    backgroundColor: color,
  })
}

/** 参考线引用只保留稳定 id，更新终点时继续复用同一绘图对象。 */
type ProfileLineRef = { readonly id: string }
/** 参考线投影结果；extending 表示尚未被后续价格触及，仍使用右侧延伸语义。 */
type ProfileLineResult = {
  readonly ref: ProfileLineRef
  readonly end: number
  readonly extending: boolean
}
/** 已完成阶段的参考线；只更新触价后的终点，不重建整期。 */
type StageLine = {
  readonly key: string
  readonly ref: ProfileLineRef
  readonly price: number
  end: number
  extending: boolean
}
/** 已完成阶段的全部绘图引用；保留期裁剪时精确删除，不依赖全局上限。 */
type StageDrawings = {
  readonly boxes: readonly ProfileRef[]
  readonly lines: readonly StageLine[]
  readonly labels: readonly ProfileRef[]
}

/** 单个指标的绘图对象预算，与契约 MAX_DRAWING_COUNT 一致。 */
const DRAWING_BUDGET = 2000
/** 折让行数的下限；再低就看不出分布形状。 */
const MIN_ROWS = 24

/** 已完成阶段；活动阶段不进入此集合，每轮重算。 */
const renderedStages = new Set<string>()
/** 已完成阶段的绘图引用，按阶段 key 复用与回收。 */
const stageDrawings = new Map<string, StageDrawings>()
/** 活动期的绘图引用；每轮重算前先删除，避免跨 bar 累积把旧阶段挤出额度。 */
let activeDrawings: StageDrawings | null = null

/** 参考线延伸到后续第一根覆盖价格的明细；未触及时使用公共right延长语义。 */
function profileLine(
  start: number,
  end: number,
  price: number,
  color: string,
  extended: boolean,
): ProfileLineResult {
  let touched = false
  if (extended) {
    for (const bar of profileBars) {
      if (!bar || bar.time < end || price < bar.low || price > bar.high) continue
      end = bar.end
      touched = true
      break
    }
  }
  const extending = extended && !touched
  return {
    ref: line.new({
      x1: start,
      x2: end,
      y1: price,
      y2: price,
      xloc: xloc.barTime,
      color,
      extend: extending ? extend.right : extend.none,
    }),
    end,
    extending,
  }
}

/** 已完成阶段的参考线只在后续价格触及时推进终点，未触及时保持延伸。 */
function updateStageLine(stage: StageLine): void {
  if (!stage.extending) return
  for (const bar of profileBars) {
    if (!bar || bar.time < stage.end || stage.price < bar.low || stage.price > bar.high) continue
    stage.end = bar.end
    stage.extending = false
    line.setX2(stage.ref, bar.end)
    line.setExtend(stage.ref, extend.none)
    return
  }
}

/**
 * 在绘图对象预算内解析实际行数与保留期数。
 *
 * 用户设定的保留期数优先：期数超预算时先按行数折让，最少保留 MIN_ROWS 行，
 * 折让仍不够才削减期数。这样设 30 期也能看到 30 天，只是每档更粗。
 *
 * @param rows 用户设定的行数
 * @param requested 用户设定的保留期数
 * @returns 实际行数与实际保留期数
 */
function resolveBudget(rows: number, requested: number): { rows: number; keep: number } {
  const fit = (value: number): number => Math.max(1, Math.floor(DRAWING_BUDGET / (value * 2 + 1)))
  let resolvedRows = rows
  let keep = Math.min(requested, fit(resolvedRows))
  if (keep < requested) {
    resolvedRows = Math.max(MIN_ROWS, Math.floor((DRAWING_BUDGET / requested - 1) / 2))
    keep = Math.min(requested, fit(resolvedRows))
  }
  return { rows: resolvedRows, keep }
}

/** 合并相邻自然期；count 为 1 时直接复用现有分组，不复制数组。 */
function mergeStageGroups(groups: readonly ProfileBar[][], count: number): ProfileBar[][] {
  const merged: ProfileBar[][] = []
  for (let i = 0; i < groups.length; i += count) merged.push(groups.slice(i, i + count).flat())
  return merged
}

/** 按原生周期边界分组并合并N期；完成期冻结，活动期只在末根重算。 */
function renderProfiles(config: ProfileConfig, isLast: boolean): void {
  // 历史阶段不输出；只在末根渲染保留期内的完成期与活动期，避免全历史建图。
  if (!isLast) return
  // 明细到达顺序不保证（增量执行、回滚历史、重复计算都会打乱），
  // 渲染前按阶段 key 重建，保证保留期取到的是最新阶段。
  stageGroups = buildGroups(profileBars)
  const groups = config.count === 1 ? stageGroups : mergeStageGroups(stageGroups, config.count)
  const { rows, keep } = resolveBudget(
    config.rowTicks !== undefined && config.rowTicks > 0
      ? resolveTickRows(config.rowTicks, config.tickSize)
      : config.rows,
    config.keep,
  )
  if (isLast && groups.length > keep) console.info(`成交量分布保留最近${keep}期（绘图对象预算）`)
  if (!profileBars.length) throw new Error('没有可用的低周期成交量明细，请检查行情源及计算周期')
  const kept = groups.slice(-keep)
  const keptKeys = new Set(kept.map((group) => String(group[0]!.key)))
  for (const key of renderedStages) if (!keptKeys.has(key)) renderedStages.delete(key)
  for (const [key, drawings] of stageDrawings) {
    if (keptKeys.has(key)) continue
    for (const ref of drawings.boxes) box.delete(ref)
    for (const stageLine of drawings.lines) line.delete(stageLine.ref)
    for (const ref of drawings.labels) label.delete(ref)
    stageDrawings.delete(key)
  }
  // 只保留当前保留期内的明细，历史分布不再随保留期增长。
  const firstKeptTime = kept[0]?.[0]?.time
  if (firstKeptTime !== undefined) {
    let drop = 0
    while (drop < profileBars.length && profileBars[drop]!.time < firstKeptTime) drop++
    if (drop > 0) {
      profileBars = profileBars.slice(drop)
      stageGroups = buildGroups(profileBars)
    }
  }
  for (let index = 0; index < kept.length; index++) {
    const group = kept[index]!
    const first = group[0]
    if (!first) continue
    const key = String(first.key)
    const active = index === kept.length - 1
    // 完成期已输出后冻结；活动期在提交检查点之后单独渲染。
    if (active) {
      __commitCheckpoint()
      // 活动期每根 K 线都重算：先撤销上一轮图元，否则累计越过 2000 后
      // 额度淘汰会静默删掉最早的阶段，表现为历史分布缺行或整期消失。
      if (activeDrawings) {
        for (const ref of activeDrawings.boxes) box.delete(ref)
        for (const stageLine of activeDrawings.lines) line.delete(stageLine.ref)
        activeDrawings = null
      }
    }
    if (!active && renderedStages.has(key)) {
      const drawings = stageDrawings.get(key)
      if (drawings) for (const stageLine of drawings.lines) updateStageLine(stageLine)
      continue
    }
    const boxes: ProfileRef[] = []
    const lines: StageLine[] = []
    const labels: ProfileRef[] = []
    const profile = buildProfile(group, rows, config.area, config.rowTicks, config.tickSize)
    if (!profile) continue
    const last = group[group.length - 1]!
    const width = ((last.end - first.time) * config.width) / 100
    // 直方图按「位置」参数贴在自己那一侧；活动期与完成期同一规则。
    const left = config.side === 'left' ? first.time : last.end - width
    // 背景标的是这一期的时间跨度，必须从阶段开盘铺到阶段结束：活动期没有结束边界，
    // 右端就是最新一根明细；直方图宽度另由「宽度」参数控制。
    const background = profileBox(
      first.time,
      last.end,
      profile.bottom,
      profile.top,
      '@token:volumeProfile.boxBackground',
    )
    if (background) boxes.push(background)
    for (let row = 0; row < rows; row++) {
      const inside = row >= profile.lo && row <= profile.hi
      const upColor = inside ? '@token:volumeProfile.valueAreaUp' : '@token:volumeProfile.up'
      const downColor = inside ? '@token:volumeProfile.valueAreaDown' : '@token:volumeProfile.down'
      const up = profile.up[row]!
      const down = profile.down[row]!
      const total = up + down
      const amount = config.mode === 'delta' ? Math.abs(up - down) : total
      const maximum = config.mode === 'delta' ? profile.maxDelta : profile.maximum
      const span = maximum > 0 ? (amount / maximum) * width : 0
      const start = config.side === 'left' ? left : left + width - span
      const bottom = profile.bottom + row * profile.step
      if (config.mode === 'updown' && total > 0) {
        const split = start + (span * up) / total
        const upBox = profileBox(start, split, bottom, bottom + profile.step, upColor)
        const downBox = profileBox(split, start + span, bottom, bottom + profile.step, downColor)
        if (upBox) boxes.push(upBox)
        if (downBox) boxes.push(downBox)
      } else {
        const bar = profileBox(
          start,
          start + span,
          bottom,
          bottom + profile.step,
          config.mode === 'delta' && up < down ? downColor : upColor,
        )
        if (bar) boxes.push(bar)
      }
    }
    if (config.showPoc) {
      const result = profileLine(
        first.time,
        last.end,
        profile.bottom + (profile.poc + 0.5) * profile.step,
        '@token:volumeProfile.pointOfControl',
        config.extendPoc,
      )
      lines.push({
        key,
        ref: result.ref,
        price: profile.bottom + (profile.poc + 0.5) * profile.step,
        end: result.end,
        extending: result.extending,
      })
      if (config.pocLabel && config.pocLabel.offsetMs > 0) {
        // 标签放在 POC 线末端右侧：贴在线尾会压在最后一根 K 线上，偏移由调用方按主图根数给出。
        labels.push(
          label.new({
            x: result.end + config.pocLabel.offsetMs,
            xloc: xloc.barTime,
            y: profile.bottom + (profile.poc + 0.5) * profile.step,
            text: config.pocLabel.text,
            color: '@token:volumeProfile.pointOfControl',
            size: 11,
            offsetY: 8,
          }),
        )
      }
    }
    if (config.showVah) {
      const result = profileLine(
        first.time,
        last.end,
        profile.bottom + (profile.hi + 1) * profile.step,
        '@token:volumeProfile.valueAreaHigh',
        config.extendVah,
      )
      lines.push({
        key,
        ref: result.ref,
        price: profile.bottom + (profile.hi + 1) * profile.step,
        end: result.end,
        extending: result.extending,
      })
    }
    if (config.showVal) {
      const result = profileLine(
        first.time,
        last.end,
        profile.bottom + profile.lo * profile.step,
        '@token:volumeProfile.valueAreaLow',
        config.extendVal,
      )
      lines.push({
        key,
        ref: result.ref,
        price: profile.bottom + profile.lo * profile.step,
        end: result.end,
        extending: result.extending,
      })
    }
    // 活动期的价值区带：与 TV 的「发展中 VA」一致，把 VAL~VAH 之间的整段涂成带状，
    // 而不是只画上下两条线。放在直方条之前，避免盖住成交量。
    if (active && config.developingVah === true && config.developingVal === true) {
      const band = profileBox(
        first.time,
        last.end,
        profile.bottom + profile.lo * profile.step,
        profile.bottom + (profile.hi + 1) * profile.step,
        '@token:volumeProfile.valueAreaUp',
      )
      if (band) boxes.unshift(band)
    }
    // 活动期的实时关键价位：只在活动期画，且静态线关闭时才补，避免重复覆盖。
    if (active) {
      const developing = [
        {
          enabled: config.developingPoc === true && !config.showPoc,
          row: profile.poc + 0.5,
          color: '@token:volumeProfile.pointOfControl',
        },
        {
          enabled: config.developingVah === true && !config.showVah,
          row: profile.hi + 1,
          color: '@token:volumeProfile.valueAreaHigh',
        },
        {
          enabled: config.developingVal === true && !config.showVal,
          row: profile.lo,
          color: '@token:volumeProfile.valueAreaLow',
        },
      ]
      for (const item of developing) {
        if (!item.enabled) continue
        const price = profile.bottom + item.row * profile.step
        const result = profileLine(first.time, last.end, price, item.color, true)
        lines.push({ key, ref: result.ref, price, end: result.end, extending: result.extending })
      }
    }
    if (active) activeDrawings = { boxes, lines }
    else {
      stageDrawings.set(key, { boxes, lines, labels })
      renderedStages.add(key)
    }
  }
}

/** 库状态检查点：明细数组、已完成阶段与绘图引用；只复制引用，不复制明细对象。 */
type ProfileState = {
  bars: ProfileBar[]
  readonly stages: readonly string[]
  readonly drawings: readonly (readonly [string, StageDrawings])[]
}

/** 运行时检查点恢复的是库自己的可变状态，不依赖绘图对象重建。 */
function isProfileState(value: unknown): value is ProfileState {
  return (
    typeof value === 'object' &&
    value !== null &&
    'bars' in value &&
    'stages' in value &&
    'drawings' in value
  )
}

const profileState = {
  checkpoint(): ProfileState {
    return {
      bars: profileBars.slice(),
      stages: [...renderedStages],
      drawings: [...stageDrawings.entries()].map(([key, drawings]) => [
        key,
        {
          boxes: drawings.boxes.slice(),
          lines: drawings.lines.map((line) => ({ ...line })),
          labels: drawings.labels.slice(),
        },
      ]),
    }
  },
  rollback(value: unknown): void {
    if (!isProfileState(value)) throw new TypeError('成交量分布检查点格式错误')
    profileBars = value.bars
    stageGroups = buildGroups(profileBars)
    renderedStages.clear()
    for (const key of value.stages) renderedStages.add(key)
    stageDrawings.clear()
    activeDrawings = null
    for (const [key, drawings] of value.drawings) stageDrawings.set(key, drawings)
  },
}

defineLibrary('volumeProfile', { collect: collectProfile, render: renderProfiles }, profileState)
