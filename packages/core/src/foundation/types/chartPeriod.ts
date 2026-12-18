// 图表数据请求周期的领域常量与分类；周期分类只由 plot-contracts 的解析结果派生。
import {
  isDailyKLinePeriod,
  isIntradayKLinePeriod,
  isMinuteKLinePeriod,
  type KLinePeriod,
} from '@363045841yyt/klinechart-plot-contracts'

/** 分时数据在 SymbolSpec.period 中使用的专用周期标识。 */
export const TIME_SHARE_PERIOD = 'timeshare' as const
/** 五日分时数据在 SymbolSpec.period 中使用的专用周期标识。 */
export const FIVE_DAY_TIME_SHARE_PERIOD = '5daytimeshare' as const
/** 五日分时请求的实际交易日数量。 */
export const FIVE_DAY_TIME_SHARE_DAYS = 5

/** 判断周期是否属于分时数据视图。 */
export function isTimeSharePeriod(period: string | undefined): boolean {
  return period === TIME_SHARE_PERIOD || period === FIVE_DAY_TIME_SHARE_PERIOD
}

/** 周期若不是 K 线周期分类输入则不做分类；非分时视图的未知周期由解析器显式拒绝。 */
function classify(period: string | undefined): KLinePeriod | null {
  if (period === undefined || isTimeSharePeriod(period)) return null
  return period
}

/** 判断周期是否属于分钟级（裸分钟单位）。 */
export function isMinutePeriod(period: string | undefined): boolean {
  const target = classify(period)
  return target !== null && isMinuteKLinePeriod(target)
}

/** 判断周期是否低于日线（固定时长且不足一天）。 */
export function isIntradayPeriod(period: string | undefined): boolean {
  const target = classify(period)
  return target !== null && isIntradayKLinePeriod(target)
}

/** 判断周期是否正好是日线。 */
export function isDailyPeriod(period: string | undefined): boolean {
  const target = classify(period)
  return target !== null && isDailyKLinePeriod(target)
}
