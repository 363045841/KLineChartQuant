/**
 * 图元时间的显示文本：锚点坐标文字与时间轴标签共用同一条粒度规则。
 *
 * 日线以下补齐时分，日线及以上保留纯日期，与时间轴刻度的粒度一致；
 * formatter 必须是当前帧的显示时区实例，这里不构造 Intl，也不写死时区。
 */

import type { TimeFormatter } from '@/foundation/time/index.js'
import { isIntradayPeriod } from '@/foundation/types/chartPeriod.js'

/**
 * 按当前图表周期格式化一个时间戳。
 *
 * @param formatter 当前帧的显示时间 formatter（与时间轴标签同一实例）
 * @param period 当前图表周期
 * @param timestamp 毫秒时间戳
 * @returns 日期，或日期加时分
 */
export function formatDrawingTime(
  formatter: TimeFormatter,
  period: string | undefined,
  timestamp: number,
): string {
  return isIntradayPeriod(period)
    ? formatter.formatDateTime(timestamp)
    : formatter.formatDate(timestamp)
}
