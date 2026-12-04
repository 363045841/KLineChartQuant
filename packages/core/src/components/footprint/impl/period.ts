/** K 线周期的毫秒宽度；只用于足迹当前 bar 的结束边界，未知周期返回 0。 */
const PERIOD_MS: Readonly<Record<string, number>> = Object.freeze({
  '1': 60_000,
  '5': 300_000,
  '15': 900_000,
  '30': 1_800_000,
  '60': 3_600_000,
  '240': 14_400_000,
  D: 86_400_000,
  W: 604_800_000,
  M: 2_592_000_000,
})

/** 返回周期毫秒；未知值返回 0，调用方据此跳过依赖边界的实时刷新。 */
export function periodMs(period: string | undefined): number {
  return period === undefined ? 0 : (PERIOD_MS[period] ?? 0)
}
