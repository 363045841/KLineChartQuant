// 图表数据请求周期的领域常量与分类。
import { KLinePeriod } from '@/data/provider/types.js'

/** 分时数据在 SymbolSpec.period 中使用的专用周期标识。 */
export const TIME_SHARE_PERIOD = 'timeshare' as const
/** 五日分时数据在 SymbolSpec.period 中使用的专用周期标识。 */
export const FIVE_DAY_TIME_SHARE_PERIOD = '5daytimeshare' as const
/** 五日分时请求的实际交易日数量。 */
export const FIVE_DAY_TIME_SHARE_DAYS = 5

/** 分钟级周期：时间轴按日内刻度、日内边界按分钟累加。 */
const MINUTE_PERIODS: ReadonlySet<string> = new Set([
  KLinePeriod.Min1,
  KLinePeriod.Min5,
  KLinePeriod.Min15,
  KLinePeriod.Min30,
  KLinePeriod.Min60,
])

/** 日内周期：分钟级加 4 小时；日线及以上不做日内边界。 */
const INTRADAY_PERIODS: ReadonlySet<string> = new Set([...MINUTE_PERIODS, KLinePeriod.Hour4])

/** 判断周期是否属于分钟级。 */
export function isMinutePeriod(period: string | undefined): boolean {
  return period !== undefined && MINUTE_PERIODS.has(period)
}

/** 判断周期是否低于日线（分钟或小时），用于日内时间显示与日内边界。 */
export function isIntradayPeriod(period: string | undefined): boolean {
  return period !== undefined && INTRADAY_PERIODS.has(period)
}

/** 判断周期是否正好是日线。 */
export function isDailyPeriod(period: string | undefined): boolean {
  return period === KLinePeriod.Daily
}

/** 判断周期是否属于分时数据视图。 */
export function isTimeSharePeriod(period: string | undefined): boolean {
  return period === TIME_SHARE_PERIOD || period === FIVE_DAY_TIME_SHARE_PERIOD
}
