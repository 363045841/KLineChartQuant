/** 周期成交量分布：统计周期独立于图表周期，算法只在共享脚本库维护。 */
const vp = importLibrary('volumeProfile')

/** 一天的分钟数；阶段单位换算成明细根数上界时使用。 */
const MINUTES_PER_DAY = 1440
/** 指标声明的绘图对象预算；同一常量为声明与库的分期计算提供唯一来源。 */
const MAX_BOXES = 2000

/**
 * POC 标签相对阶段末端的偏移根数。
 *
 * 取 8 根：约等于「周线POC」四个字的屏幕宽度。用主图根数换算成时间，
 * 缩放变化时视觉间距基本不变；按阶段百分比算会随阶段长短漂移。
 */
const POC_LABEL_BARS = 8

/**
 * 一个阶段覆盖的明细根数上界：按单位换算成分钟，K 线取一天封顶。
 *
 * 必须是顶层函数：Request 的选项在声明期求值，不能引用 onBar 的局部变量。
 *
 * @param unit 阶段单位
 * @returns 该阶段最多覆盖的 1 分钟明细根数
 */
function unitMinutesOf(unit: string): number {
  if (unit === 'week') return 7 * MINUTES_PER_DAY
  if (unit === 'month') return 31 * MINUTES_PER_DAY
  return MINUTES_PER_DAY
}

/**
 * 解析阶段单位：「自动」时日内用周、日线及以上用月，避免与 SVP 的日内分布重合。
 *
 * 必须是顶层函数：Request 的选项与回调都不能引用 onBar 的局部变量。
 *
 * @param periodUnit 用户选择的单位
 * @param mainMinutes 主图周期（分钟）
 * @returns day / week / month / candle
 */
function resolveUnit(periodUnit: string, mainMinutes: number): string {
  if (periodUnit !== 'auto') return periodUnit
  return mainMinutes >= MINUTES_PER_DAY ? 'month' : 'week'
}

/**
 * 阶段单位到 timeOpen 的周期写法。
 *
 * @param unit 已解析的阶段单位
 * @returns D / W / M
 */
function unitPeriodCode(unit: string): string {
  return unit === 'day' ? 'D' : unit === 'week' ? 'W' : 'M'
}

defineIndicator({
  version: 2,
  name: 'PVP',
  title: 'Adaptive PVP · 周期成交量分布',
  position: Position.main,
  // 自写脚本：按用户自定义脚本展示，不进内置指标区（便于单独分发）。
  panelSection: 'scripts',
  info: '按指定数量的 K 线、天、周或月统计各价格区间的成交量，默认每 1 天一张分布；横条越长，成交量越大。使用低周期 K 线的高低价区间近似分摊成交量，上/下按 K 线涨跌划分，并非逐笔成交或真实买卖量。POC 为成交量最大的价位，VAH/VAL 为价值区上下沿。计算周期控制明细粒度，行数控制价格分档，价值区百分比控制覆盖的成交量比例；宽度、位置和保留期数控制显示，延长线在后续价格首次触及时停止。日界时区留空时按交易所会话切分，填了则按该时区自然日切分（加密永续默认 UTC，日界在北京 08:00）。',
  maxBoxesCount: MAX_BOXES,
  maxLinesCount: 2000,
  onBar() {
    // 明细周期默认自动：宿主按主图周期选档，并按根数上限压窗口。
    const calculationPeriod = input.detailTimeframe(Timeframe.auto, {
      title: '明细周期',
      options: [
        Timeframe.auto,
        Timeframe.minute1,
        Timeframe.minute5,
        Timeframe.minute15,
        Timeframe.minute30,
        Timeframe.hour1,
        Timeframe.hour4,
        Timeframe.day,
      ],
    })
    // 上限要够覆盖「保留期数」：日线以下保 1 分钟明细时，8 个会话约需 1.2 万根，
    // 8 周的周期分布约需 1.8 万根。给到 10 万与宿主明细上限一致，避免保留期数与窗口脱节。
    const detailBudget = input.int(20000, {
      title: '明细根数上限',
      min: 1000,
      max: 100000,
      step: 1000,
    })
    const periodCount = input.int(1, { title: '阶段数量', min: 1, max: 12 })
    const periodUnit = input.string('auto', {
      title: '阶段单位',
      options: [
        { value: 'auto', label: '自动（日内周、日线以上月）' },
        { value: 'candle', label: 'K线' },
        { value: 'day', label: '天' },
        { value: 'week', label: '周' },
        { value: 'month', label: '月' },
      ],
    })
    // 分组日界：留空跟随交易所会话，填了就按该时区的自然日切。
    // 加密永续的会话时区是 UTC，日界落在北京 08:00；填 Asia/Shanghai 可以按本地日分组。
    const dayZone = input.string('', { title: '日界时区（空为交易所时区）' })
    const volumeMode = input.string('updown', {
      title: '成交量',
      options: [
        { value: 'total', label: 'Total' },
        { value: 'updown', label: 'Up/Down' },
        { value: 'delta', label: 'Delta' },
      ],
    })
    const valueAreaPercent = input.float(70, { title: '价值区成交量', min: 1, max: 100 })
    const rowLayout = input.string('rows', {
      title: '行布局',
      options: [
        { value: 'rows', label: '行数' },
        { value: 'ticks', label: '每行 tick 数' },
      ],
    })
    const rowSize = input.int(120, { title: '行数', min: 4, max: 400 })
    const rowTicks = input.int(4, { title: '每行 tick 数', min: 1, max: 200 })
    const boxWidthPercent = input.float(30, { title: '宽度（阶段百分比）', min: 5, max: 100 })
    const boxPosition = input.string('left', {
      title: '位置',
      options: [
        { value: 'left', label: '左' },
        { value: 'right', label: '右' },
      ],
    })
    const showPoc = input.bool(true, { title: 'POC' })
    const developingPoc = input.bool(false, { title: '活动期 POC 实时线' })
    const developingVah = input.bool(false, { title: '活动期 VAH 实时线' })
    const developingVal = input.bool(false, { title: '活动期 VAL 实时线' })
    const showVah = input.bool(true, { title: 'VAH' })
    const showVal = input.bool(true, { title: 'VAL' })
    const extendPoc = input.bool(false, { title: '向右延长 POC' })
    const extendVah = input.bool(false, { title: '向右延长 VAH' })
    const extendVal = input.bool(false, { title: '向右延长 VAL' })
    const keepPeriods = input.int(8, { title: '保留期数', min: 1, max: 240 })
    const [t, e, o, h, l, c, v, k] = request.securityLowerTf(
      syminfo.tickerId,
      calculationPeriod,
      () =>
        [
          time,
          timeClose(timeframe.period || 'D'),
          open,
          high,
          low,
          close,
          volume,
          // 回调在声明期会被求值一次（推断元组宽度），那时读不到主图周期；
          // 用 'D' 兜过这一次，真正运行时拿到的才是主图周期。
          dayZone !== ''
            ? timeOpen(
                unitPeriodCode(
                  resolveUnit(periodUnit, timeframe.inSeconds(timeframe.period || 'D') / 60),
                ),
                '0000-2400',
                dayZone,
              )
            : timeOpen(
                unitPeriodCode(
                  resolveUnit(periodUnit, timeframe.inSeconds(timeframe.period || 'D') / 60),
                ),
              ),
        ] as const,
      // auto 只声明窗口；显式周期把窗口换算成该类 K 线的根数。选项只能引用参数与顶层常量。
      // 声明期读不到主图周期：auto 可能落到周或月，窗口按最粗的月估下限。
      {
        ...(calculationPeriod === Timeframe.auto
          ? {
              calcLookbackMinutes: Math.max(
                MINUTES_PER_DAY * 12,
                (keepPeriods + 1) *
                  periodCount *
                  unitMinutesOf(periodUnit === 'auto' ? 'month' : periodUnit),
              ),
              maxBars: detailBudget,
            }
          : {
              calcBarsCount: Math.ceil(
                Math.max(
                  MINUTES_PER_DAY * 12,
                  (keepPeriods + 1) *
                    periodCount *
                    unitMinutesOf(periodUnit === 'auto' ? 'month' : periodUnit),
                ) /
                  (timeframe.inSeconds(calculationPeriod) / 60),
              ),
            }),
      },
    )
    const unit = resolveUnit(periodUnit, timeframe.inSeconds(timeframe.period || 'D') / 60)
    vp.collect(t, e, o, h, l, c, v, unit === 'candle' ? k.map(() => barIndex) : k, time[0])
    vp.render(
      {
        rows: rowSize,
        ...(rowLayout === 'ticks' ? { rowTicks, tickSize: syminfo.mintick } : {}),
        area: valueAreaPercent,
        width: boxWidthPercent,
        barMs: timeframe.inSeconds(timeframe.period || 'D') * 1000,
        maxBoxes: MAX_BOXES,
        side: boxPosition,
        mode: volumeMode,
        showPoc,
        pocLabel:
          unit === 'week' || unit === 'month'
            ? {
                text: unit === 'week' ? '周线POC' : '月线POC',
                offsetMs: timeframe.inSeconds(timeframe.period || 'D') * POC_LABEL_BARS * 1000,
              }
            : undefined,
        showVah,
        showVal,
        developingPoc,
        developingVah,
        developingVal,
        extendPoc,
        extendVah,
        extendVal,
        count: periodCount,
        keep: keepPeriods,
      },
      barstate.isLast,
    )
  },
})
