/**
 * 周期的毫秒宽度：唯一语义来自 plot-contracts 的周期解析器。
 *
 * 未知周期直接拒绝，不返回哨兵值；调用方不得再把非法周期当缺省处理。
 */
import { parseKLinePeriod } from '@363045841yyt/klinechart-plot-contracts'

/**
 * 返回规范周期的名义毫秒数。
 *
 * @param period 规范周期标识
 * @returns 名义毫秒数
 */
export function periodMs(period: string): number {
  const parsed = parseKLinePeriod(period)
  return (parsed.kind === 'duration' ? parsed.seconds : parsed.nominalSeconds) * 1000
}
