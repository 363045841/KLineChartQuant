/**
 * 交易日划分：按市场会话声明的日界把时间戳归入交易日。
 *
 * 日界取 `dayBoundary`（时刻 + 时区）；省略表示自然日 00:00。
 *
 * 不读取任何交易日历：周末、节假日造成的行情缺口不会产生额外语义，
 * 相邻两根 K 线分属不同交易日即视为一次交易日切换。
 *
 * 时区偏移按每根 K 线自身的时间戳解析，跨夏令时切换时仍落在真实墙钟日界上。
 */

import type { ScriptMarketSession } from '@363045841yyt/klinechart-plot-contracts'
import { DAY_MS, zoneOffsetMs } from './dtf.js'

/** 交易日划分所需的会话字段；时间戳以外的配置不参与计算。 */
export type TradingDaySession = Pick<ScriptMarketSession, 'timeZone' | 'dayBoundary'>

/** 把 `HH:mm` 形式的日界解析为当天分钟数；非法配置直接失败。 */
function dayBoundaryMinutes(value: string): number {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value)
  if (!match) throw new TypeError(`dayBoundary.time 必须是 HH:mm：${value}`)
  const hour = Number(match[1])
  const minute = Number(match[2])
  if (hour > 23 || minute > 59) throw new TypeError(`dayBoundary.time 超出范围：${value}`)
  return hour * 60 + minute
}

/**
 * 创建交易日索引函数。
 *
 * @param session 市场会话；消费时区、`dayBoundary` 与交易日起点
 * @param _referenceTimestamp 保留参数；偏移改为逐根解析，不再使用窗口参考值
 * @returns 时间戳 → 交易日索引；无效时间戳返回 NaN
 */
export function createTradingDayIndexer(
  session: TradingDaySession,
  _referenceTimestamp: number,
): (timestamp: number) => number {
  const boundary = session.dayBoundary
  const startMs = boundary === undefined ? 0 : dayBoundaryMinutes(boundary.time) * 60_000
  const zone = boundary === undefined ? session.timeZone : boundary.zone
  return (timestamp) =>
    Number.isFinite(timestamp)
      ? Math.floor((timestamp + zoneOffsetMs(timestamp, zone) - startMs) / DAY_MS)
      : Number.NaN
}
