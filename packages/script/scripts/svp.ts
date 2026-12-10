/** 交易时段成交量分布：低周期明细在自身市场时区分组，通过公共box/line输出。 */
const vp = importLibrary('volumeProfile')

/** 阶段单位是交易日，一个阶段最多 1440 根 1 分钟明细。 */
const MINUTES_PER_DAY = 1440
/** 指标声明的绘图对象预算；同一常量为声明与库的分期计算提供唯一来源。 */
const MAX_BOXES = 2000
/**
 * 明细窗口下限（天）。
 *
 * Request 选项在声明期求值，那里读到的保留期数可能还是默认值；窗口按它的最大值兜底，
 * 用户把保留期数调大时才不会只拿到 8 天的明细。窗口上限仍由脚本声明控制。
 */
const DETAIL_WINDOW_DAYS = 12

defineIndicator({
  version: 2,
  name: 'SVP',
  title: 'Adaptive SVP · 交易时段成交量分布',
  position: Position.main,
  // 自写脚本：按用户自定义脚本展示，不进内置指标区（便于单独分发）。
  panelSection: 'scripts',
  info: '按交易日统计各价格区间的成交量，可选择完整交易日、常规盘或自定义时段；横条越长，成交量越大。使用低周期 K 线的高低价区间近似分摊成交量，上/下按 K 线涨跌划分，并非逐笔成交或真实买卖量。POC 为成交量最大的价位，VAH/VAL 为价值区上下沿。计算周期控制明细粒度，行数控制价格分档，价值区百分比控制覆盖的成交量比例；自定义时区留空时使用交易所时区。宽度、位置和保留期数控制显示，延长线在后续价格首次触及时停止。日界时区留空时按交易所会话切分，填了则按该时区自然日切分（加密永续默认 UTC，日界在北京 08:00）。',
  maxBoxesCount: MAX_BOXES,
  maxLinesCount: 2000,
  onBar() {
    // 明细周期默认自动：宿主按主图周期选档，并按下面的根数上限压窗口。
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
    const sessionMode = input.string('all', {
      title: '交易时段',
      options: [
        { value: 'all', label: '完整交易日' },
        { value: 'regular', label: '常规盘' },
        { value: 'custom', label: '自定义' },
      ],
    })
    const sessionHours = input.session('0930-1600', { title: '自定义时段' })
    const sessionTimezone = input.string('', { title: '自定义时区（空为交易所时区）' })
    // 分组日界：留空跟随交易所会话（timeTradingDay），填了就按该时区的自然日切。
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
          timeClose(),
          open,
          high,
          low,
          close,
          volume,
          dayZone !== ''
            ? timeOpen('D', '0000-2400', dayZone)
            : sessionMode === 'custom'
              ? timeOpen('D', sessionHours, sessionTimezone || undefined)
              : sessionMode === 'regular' && !session.isMarket
                ? Number.NaN
                : timeTradingDay,
        ] as const,
      // auto 只声明窗口；显式周期把窗口换算成该类 K 线的根数。选项只能引用参数与顶层常量。
      {
        ...(calculationPeriod === Timeframe.auto
          ? {
              calcLookbackMinutes: Math.max(DETAIL_WINDOW_DAYS, keepPeriods + 1) * MINUTES_PER_DAY,
              maxBars: detailBudget,
            }
          : {
              calcBarsCount: Math.ceil(
                (Math.max(DETAIL_WINDOW_DAYS, keepPeriods + 1) * MINUTES_PER_DAY) /
                  (timeframe.inSeconds(calculationPeriod) / 60),
              ),
            }),
      },
    )
    vp.collect(t, e, o, h, l, c, v, k, time[0])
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
        showVah,
        showVal,
        developingPoc,
        developingVah,
        developingVal,
        extendPoc,
        extendVah,
        extendVal,
        count: 1,
        keep: keepPeriods,
      },
      barstate.isLast,
    )
  },
})
