/**
 * 价格行为纯函数：缺口、订单块与流动性的形成和后续事件。
 *
 * 从 Vela 的 priceAction.ts 移植；只读升序 OHLC，不依赖绘制或投影。
 * 形成区间与生命周期事件分开：旧图元按锚点重算区间，来源快照则固定区间，
 * 只在来源形成完成后的当前周期 K 线上评估事件。
 */

export interface PriceActionBar {
  open: number
  high: number
  low: number
  close: number
}

const GAP_REACH = 3

/** 第 i 根蜡烛的缺口；第 i 根是中间蜡烛。 */
function gapAt(
  bars: readonly PriceActionBar[],
  i: number,
): { bull: boolean; top: number; bottom: number } | null {
  const prev = bars[i - 1]
  const next = bars[i + 1]
  if (!prev || !next || !bars[i]) return null
  if (next.low > prev.high) return { bull: true, top: next.low, bottom: prev.high }
  if (next.high < prev.low) return { bull: false, top: prev.low, bottom: next.high }
  return null
}

/** 最近的缺口；最多向两侧搜索三根蜡烛。index 是缺口中间 K 线。 */
export function nearestGap(
  bars: readonly PriceActionBar[],
  i: number,
): { index: number; bull: boolean; top: number; bottom: number } | null {
  for (let k = 0; k <= GAP_REACH; k += 1) {
    for (const j of k === 0 ? [i] : [i - k, i + k]) {
      const gap = gapAt(bars, j)
      if (gap) return { index: j, ...gap }
    }
  }
  return null
}

export interface GapState {
  index: number
  bull: boolean
  top: number
  bottom: number
  mid: number
  tested: number | null
  half: number | null
  filled: number | null
  inverted: number | null
}

/** 固定缺口区间；只描述方向与上下沿，不含形成位置。 */
export interface GapRange {
  bull: boolean
  top: number
  bottom: number
}

/** 固定缺口区间在后续 K 线上的测试、50%、回补与反转位置。 */
export interface GapEvents {
  tested: number | null
  half: number | null
  filled: number | null
  inverted: number | null
}

/**
 * 只按固定缺口区间评估后续事件；fromIndex 是允许参与判断的第一根 K 线。
 *
 * 返回的索引都是 bars 数组下标。
 */
export function evaluateGapEvents(
  bars: readonly PriceActionBar[],
  range: GapRange,
  fromIndex = 0,
): GapEvents {
  const { bull, top, bottom } = range
  const mid = (top + bottom) / 2
  let tested: number | null = null
  let half: number | null = null
  let filled: number | null = null
  let inverted: number | null = null
  for (let j = Math.max(0, fromIndex); j < bars.length && inverted === null; j += 1) {
    const bar = bars[j]!
    const reach = bull ? bar.low : bar.high
    const into = (value: number) => (bull ? reach <= value : reach >= value)
    if (tested === null && into(bull ? top : bottom)) tested = j
    if (half === null && into(mid)) half = j
    if (filled === null && into(bull ? bottom : top)) filled = j
    if (filled !== null && (bull ? bar.close < bottom : bar.close > top)) inverted = j
  }
  return { tested, half, filled, inverted }
}

/** 缺口及其后续测试/回补/反向。 */
export function gapState(bars: readonly PriceActionBar[], i: number): GapState | null {
  const gap = nearestGap(bars, i)
  if (!gap) return null
  const { index, bull, top, bottom } = gap
  const mid = (top + bottom) / 2
  const events = evaluateGapEvents(bars, { bull, top, bottom }, index + 2)
  return { index, bull, top, bottom, mid, ...events }
}

export interface BlockState {
  index: number
  bull: boolean
  top: number
  bottom: number
  mid: number
  tested: number | null
  half: number | null
  broken: number | null
  retest: number | null
}

/** 固定订单块区间；方向与上下沿由来源信号 K 线一次性算出。 */
export interface BlockRange {
  bull: boolean
  top: number
  bottom: number
}

/** 固定订单块区间在后续 K 线上的测试、50%、破坏与回踩位置。 */
export interface BlockEvents {
  tested: number | null
  half: number | null
  broken: number | null
  retest: number | null
}

/** 从单根信号 K 线取出订单块方向与上下沿。 */
export function orderBlockRange(
  candle: PriceActionBar,
  range: 'body' | 'wick',
): BlockRange {
  const bull = candle.close < candle.open
  return {
    bull,
    top: range === 'body' ? Math.max(candle.open, candle.close) : candle.high,
    bottom: range === 'body' ? Math.min(candle.open, candle.close) : candle.low,
  }
}

/**
 * 只按固定订单块区间评估后续事件；fromIndex 是允许参与判断的第一根 K 线。
 *
 * 保留原状态机：离开区间后才记录测试/50%，破坏后先离开再回踩才记录 retest。
 */
export function evaluateBlockEvents(
  bars: readonly PriceActionBar[],
  range: BlockRange,
  fromIndex = 0,
): BlockEvents {
  const { bull, top, bottom } = range
  const mid = (top + bottom) / 2
  let left = false
  let tested: number | null = null
  let half: number | null = null
  let broken: number | null = null
  let leftAfterBreak = false
  let retest: number | null = null
  for (let j = Math.max(0, fromIndex); j < bars.length && retest === null; j += 1) {
    const bar = bars[j]!
    if (broken === null) {
      if (!left) left = bull ? bar.low > top : bar.high < bottom
      else {
        if (tested === null && (bull ? bar.low <= top : bar.high >= bottom)) tested = j
        if (half === null && (bull ? bar.low <= mid : bar.high >= mid)) half = j
      }
      if (bull ? bar.close < bottom : bar.close > top) broken = j
    } else if (!leftAfterBreak) leftAfterBreak = bull ? bar.high < bottom : bar.low > top
    else if (bull ? bar.high >= bottom : bar.low <= top) retest = j
  }
  return { tested, half, broken, retest }
}

/** 订单块及其测试/破坏/回踩。 */
export function blockState(
  bars: readonly PriceActionBar[],
  i: number,
  range: 'body' | 'wick',
): BlockState | null {
  const candle = bars[i]
  if (!candle) return null
  const { bull, top, bottom } = orderBlockRange(candle, range)
  const mid = (top + bottom) / 2
  const events = evaluateBlockEvents(bars, { bull, top, bottom }, i + 1)
  return { index: i, bull, top, bottom, mid, ...events }
}

export interface LiquidityState {
  index: number
  high: boolean
  price: number
  swept: number | null
  broken: number | null
}

/** 固定流动性价位；side 决定取信号 K 线高点还是低点。 */
export interface LiquidityLevel {
  high: boolean
  price: number
}

/** 未来 K 线上的扫单与突破位置。 */
export interface LiquidityEvents {
  swept: number | null
  broken: number | null
}

/** 从单根信号 K 线与方向取出流动性价位。 */
export function liquidityLevel(
  candle: PriceActionBar,
  side: 'high' | 'low',
): LiquidityLevel {
  const high = side === 'high'
  return { high, price: high ? candle.high : candle.low }
}

/**
 * 只按固定流动性价位评估后续事件；fromIndex 是允许参与判断的第一根 K 线。
 *
 * 与原有口径一致：先扫单，收盘越过价位才确认突破；突破后不再更新扫单。
 */
export function evaluateLiquidityEvents(
  bars: readonly PriceActionBar[],
  level: LiquidityLevel,
  fromIndex = 0,
): LiquidityEvents {
  const { high, price } = level
  let swept: number | null = null
  let broken: number | null = null
  for (let j = Math.max(0, fromIndex); j < bars.length && broken === null; j += 1) {
    const bar = bars[j]!
    if (high ? bar.close > price : bar.close < price) broken = j
    else if (swept === null && (high ? bar.high > price : bar.low < price)) swept = j
  }
  return { swept, broken }
}

/** 高点/低点流动性及其扫单/突破。 */
export function liquidityState(
  bars: readonly PriceActionBar[],
  i: number,
  side: 'high' | 'low',
): LiquidityState | null {
  const candle = bars[i]
  if (!candle) return null
  const { high, price } = liquidityLevel(candle, side)
  const events = evaluateLiquidityEvents(bars, { high, price }, i + 1)
  return { index: i, high, price, ...events }
}
