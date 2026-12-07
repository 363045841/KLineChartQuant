/**
 * K 线周期的毫秒宽度：周期字符串与宿主 `KLinePeriod` 完全一致。
 *
 * 周期的语义只由 plot-contracts 的 `timeframeSeconds` 解释，这里只做缓存和未知值收敛；
 * 未知周期返回 0，调用方据此判定“不是 K 线周期”，而不是猜一个默认值。
 */

import { timeframeSeconds } from '@363045841yyt/klinechart-plot-contracts'

const cache = new Map<string, number>()

/**
 * 返回周期的毫秒宽度。
 *
 * @param period 周期字符串（`'1'`、`'60'`、`'D'` 等）；缺省或未知返回 0
 * @returns 毫秒数；非 K 线周期为 0
 */
export function periodMs(period: string | undefined): number {
  if (period === undefined || period.length === 0) return 0
  const cached = cache.get(period)
  if (cached !== undefined) return cached
  let milliseconds = 0
  try {
    milliseconds = timeframeSeconds(period) * 1000
  } catch {
    milliseconds = 0
  }
  cache.set(period, milliseconds)
  return milliseconds
}
