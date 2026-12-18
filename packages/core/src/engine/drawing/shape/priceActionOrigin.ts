/**
 * 价格行为来源快照：在创建图元或重新定位锚点时，把来源周期与形成区间固化下来。
 *
 * 只读当前周期的升序 K 线；重算口径复用 priceAction 的纯函数，不依赖投影或渲染。
 */
import type { PriceActionOrigin } from '@363045841yyt/klinechart-plot-contracts'
import { periodMs } from '@/foundation/time/period.js'
import { nearestGap, type PriceActionBar } from './priceAction.js'

/** 来源快照允许的价格行为图元种类。 */
export type PriceActionOriginKind = PriceActionOrigin['kind']

/** 捕获来源快照所需的最小子集：K 线开盘时间与 OHLC。 */
export interface PriceActionOriginBar extends PriceActionBar {
  readonly timestamp: number
}

/** 捕获来源快照的输入；锚点时间按当前周期槽位就近落到一根真实 K 线。 */
export interface CapturePriceActionOriginInput {
  readonly kind: PriceActionOriginKind
  readonly period: string
  readonly bars: readonly PriceActionOriginBar[]
  readonly anchorTime: number
  /** 当前参数；保留参数入口，价格行为形成位置本身只由 K 线与锚点决定。 */
  readonly params?: Readonly<Record<string, unknown>>
}

/** 是否为带来源快照的价格行为图元。 */
export function isPriceActionKind(kind: string): kind is PriceActionOriginKind {
  return kind === 'fair-value-gap' || kind === 'order-block' || kind === 'liquidity'
}

/** 从实际 K 线间距推断一根 K 线的毫秒宽度；不足两根时退回周期定义。 */
function barStep(
  bars: readonly PriceActionOriginBar[],
  index: number,
  period: string,
): number | null {
  const current = bars[index]
  if (!current) return null
  const next = bars[index + 1]
  if (next && next.timestamp > current.timestamp) return next.timestamp - current.timestamp
  const previous = bars[index - 1]
  if (previous && current.timestamp > previous.timestamp)
    return current.timestamp - previous.timestamp
  for (let i = 1; i < bars.length; i += 1) {
    const gap = bars[i]!.timestamp - bars[i - 1]!.timestamp
    if (gap > 0) return gap
  }
  const periodWidth = periodMs(period)
  return periodWidth > 0 ? periodWidth : null
}

/** 给定来源 K 线下标后，找到下一根源 K 线的开盘时间；最后一根用步长外推。 */
function nextBarOpenTime(
  bars: readonly PriceActionOriginBar[],
  index: number,
  period: string,
): number | null {
  const current = bars[index]
  if (!current) return null
  const next = bars[index + 1]
  if (next) return next.timestamp
  const step = barStep(bars, index, period)
  return step === null ? null : current.timestamp + step
}

/**
 * 把锚点时间落到当前周期的 K 线下标。
 *
 * 先找精确开盘时间，否则允许半个槽位内的偏移，与旧的就近取整索引口径一致；
 * 未来留白或超出已加载数据时返回 null，让图元保留无快照回退。
 */
function locateAnchorBar(
  bars: readonly PriceActionOriginBar[],
  anchorTime: number,
  period: string,
): number | null {
  if (bars.length === 0 || !Number.isFinite(anchorTime)) return null
  let nearest = 0
  let best = Infinity
  for (let i = 0; i < bars.length; i += 1) {
    const diff = Math.abs(bars[i]!.timestamp - anchorTime)
    if (diff < best) {
      best = diff
      nearest = i
    }
  }
  if (best === 0) return nearest
  const current = bars[nearest]!
  let step: number | null = null
  const next = bars[nearest + 1]
  if (next && next.timestamp > current.timestamp) step = next.timestamp - current.timestamp
  const previous = bars[nearest - 1]
  if (previous && current.timestamp > previous.timestamp) {
    const backward = current.timestamp - previous.timestamp
    step = step === null ? backward : Math.min(step, backward)
  }
  if (step === null) {
    const periodWidth = periodMs(period)
    if (periodWidth > 0) step = periodWidth
  }
  if (step === null || best > step / 2 + 1e-6) return null
  return nearest
}

/**
 * 捕获价格行为图元的来源快照。
 *
 * FVG 复用 nearestGap 的搜索口径并记录实际缺口中间 K 线所在的形成区间；
 * 订单块与流动性记录信号 K 线 OHLC，后续切换 range 或 side 时仍能从快照重算。
 * 锚点附近没有缺口或当前没有可用 K 线时返回 null，由调用方保持无快照回退旧行为。
 */
export function capturePriceActionOrigin(
  input: CapturePriceActionOriginInput,
): PriceActionOrigin | null {
  void input.params
  const { kind, period, bars, anchorTime } = input
  const index = locateAnchorBar(bars, anchorTime, period)
  if (index === null) return null
  if (kind === 'fair-value-gap') {
    const gap = nearestGap(bars, index)
    if (!gap) return null
    const left = bars[gap.index - 1]
    if (!left) return null
    // 中间 K 线是 gap.index；缺口形成于中间、左、右三根，生命周期从右蜡烛之后开始。
    const activeFrom = nextBarOpenTime(bars, gap.index + 1, period)
    if (activeFrom === null) return null
    return {
      kind: 'fair-value-gap',
      period,
      startTime: left.timestamp,
      activeFrom,
      bull: gap.bull,
      top: gap.top,
      bottom: gap.bottom,
    }
  }
  const signal = bars[index]!
  const activeFrom = nextBarOpenTime(bars, index, period)
  if (activeFrom === null) return null
  const candle = {
    period,
    startTime: signal.timestamp,
    activeFrom,
    open: signal.open,
    high: signal.high,
    low: signal.low,
    close: signal.close,
  }
  return kind === 'order-block'
    ? { kind: 'order-block', ...candle }
    : { kind: 'liquidity', ...candle }
}
