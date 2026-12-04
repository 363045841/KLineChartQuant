/**
 * 交易日划分：只按市场会话声明的「交易日起点」把时间戳归入交易日。
 *
 * 起点有两种表达，`dayBoundary` 优先：
 * - `dayBoundary`：指定时区的墙钟时刻（外汇 17:00 纽约），与脚本侧 `time_tradingday` 同源；
 * - `tradingDayStartMinute`：市场时区墙钟分钟数，省略即自然日 00:00。
 *
 * 两者语义一致：墙钟时刻不早于日界的 K 线归下一交易日，因此跨零点本身不构成切换。
 *
 * 不读取任何交易日历：周末、节假日造成的行情缺口不会产生额外语义，
 * 相邻两根 K 线分属不同交易日即视为一次交易日切换。
 *
 * 时区偏移与时间轴刻度共用同一取舍：按参考时间戳解析一次偏移，窗口内的
 * 差异最多只有 DST 切换的那一小时，且切换点（凌晨 2 点）不落在任何内置市场的
 * 交易日起点上。
 */

import type { ScriptMarketSession } from '@363045841yyt/klinechart-plot-contracts'
import { DAY_MS, zoneOffsetMs } from './dtf.js'

/**
 * 交易日划分所需的会话字段；时间戳以外的配置不参与计算。
 *
 * `dayBoundary` 的形状与 plot-contracts 的 `SessionDayBoundary` 一致，直接取自同一契约，
 * 避免 core 另立一份结构导致两侧字段漂移。
 */
export type TradingDaySession = Pick<
  ScriptMarketSession,
  'timeZone' | 'tradingDayStartMinute' | 'dayBoundary'
>

/**
 * 把 `HH:mm` 形式的日界解析为当天分钟数。
 *
 * 与脚本侧 timeApi 的解析规则一致：格式或取值非法直接失败，不静默回退午夜。
 *
 * @param value 24 小时制时刻，例如 `"17:00"`
 * @returns 自当地零点起的分钟数（0–1439）
 */
function dayBoundaryMinutes(value: string): number {
  const match = /^(\d{2}):(\d{2})$/.exec(value)
  if (!match) throw new TypeError(`dayBoundary.time 必须是 HH:mm：${value}`)
  const hour = Number(match[1])
  const minute = Number(match[2])
  if (hour > 23 || minute > 59) throw new TypeError(`dayBoundary.time 超出范围：${value}`)
  return hour * 60 + minute
}

/**
 * 创建交易日索引函数。
 *
 * 返回值把时间戳映射为连续整数：同一天的 K 线得到相同值，交易日切换处递增，
 * 因此调用方只需比较相邻两根 K 线的索引即可判断分隔位置。
 *
 * 日界优先取 `dayBoundary`：先把时间戳按日界时区换算成墙钟，再整体平移
 * `日界分钟数 × 60000` 后按 24 小时取整，于是墙钟时刻不早于日界的 bar 归下一交易日，
 * 与脚本侧 timeApi 的 `time_tradingday` 完全一致。未配置时沿用 `tradingDayStartMinute`。
 *
 * @param session 市场会话；消费时区、`dayBoundary` 与交易日起点
 * @param referenceTimestamp 窗口内任一真实时间戳，用于解析时区偏移
 * @returns 时间戳 → 交易日索引；无效时间戳返回 NaN
 */
export function createTradingDayIndexer(
  session: TradingDaySession,
  referenceTimestamp: number,
): (timestamp: number) => number {
  const boundary = session.dayBoundary
  // 日界口径与旧口径共用同一条公式，只在起点分钟数与时区来源上分叉。
  const startMs =
    boundary === undefined
      ? (session.tradingDayStartMinute ?? 0) * 60_000
      : dayBoundaryMinutes(boundary.time) * 60_000
  const zone = boundary === undefined ? session.timeZone : boundary.zone
  const offsetMs = zoneOffsetMs(referenceTimestamp, zone)
  return (timestamp) => Math.floor((timestamp + offsetMs - startMs) / DAY_MS)
}
