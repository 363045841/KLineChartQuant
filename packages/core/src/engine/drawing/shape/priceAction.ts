/**
 * 价格行为纯函数：缺口、订单块与流动性的形成和后续事件。
 *
 * 从 Vela 的 priceAction.ts 移植；只读升序 OHLC，不依赖绘制或投影。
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

/** 最近的缺口；最多向两侧搜索三根蜡烛。 */
function nearestGap(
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

/** 缺口及其后续测试/回补/反向。 */
export function gapState(bars: readonly PriceActionBar[], i: number): GapState | null {
  const gap = nearestGap(bars, i)
  if (!gap) return null
  const { index, bull, top, bottom } = gap
  const mid = (top + bottom) / 2
  let tested: number | null = null
  let half: number | null = null
  let filled: number | null = null
  let inverted: number | null = null
  for (let j = index + 2; j < bars.length && inverted === null; j += 1) {
    const bar = bars[j]!
    const reach = bull ? bar.low : bar.high
    const into = (value: number) => (bull ? reach <= value : reach >= value)
    if (tested === null && into(bull ? top : bottom)) tested = j
    if (half === null && into(mid)) half = j
    if (filled === null && into(bull ? bottom : top)) filled = j
    if (filled !== null && (bull ? bar.close < bottom : bar.close > top)) inverted = j
  }
  return { index, bull, top, bottom, mid, tested, half, filled, inverted }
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

/** 订单块及其测试/破坏/回踩。 */
export function blockState(
  bars: readonly PriceActionBar[],
  i: number,
  range: 'body' | 'wick',
): BlockState | null {
  const candle = bars[i]
  if (!candle) return null
  const bull = candle.close < candle.open
  const top = range === 'body' ? Math.max(candle.open, candle.close) : candle.high
  const bottom = range === 'body' ? Math.min(candle.open, candle.close) : candle.low
  const mid = (top + bottom) / 2
  let left = false
  let tested: number | null = null
  let half: number | null = null
  let broken: number | null = null
  let leftAfterBreak = false
  let retest: number | null = null
  for (let j = i + 1; j < bars.length && retest === null; j += 1) {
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
  return { index: i, bull, top, bottom, mid, tested, half, broken, retest }
}

export interface LiquidityState {
  index: number
  high: boolean
  price: number
  swept: number | null
  broken: number | null
}

/** 高点/低点流动性及其扫单/突破。 */
export function liquidityState(
  bars: readonly PriceActionBar[],
  i: number,
  side: 'high' | 'low',
): LiquidityState | null {
  const candle = bars[i]
  if (!candle) return null
  const high = side === 'high'
  const price = high ? candle.high : candle.low
  let swept: number | null = null
  let broken: number | null = null
  for (let j = i + 1; j < bars.length && broken === null; j += 1) {
    const bar = bars[j]!
    if (high ? bar.close > price : bar.close < price) broken = j
    else if (swept === null && (high ? bar.high > price : bar.low < price)) swept = j
  }
  return { index: i, high, price, swept, broken }
}
