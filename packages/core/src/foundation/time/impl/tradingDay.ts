/**
 * 交易日划分：Core 渲染层复用 plot-contracts 的交易日归属规则。
 *
 * 交易日身份只由 `dayBoundary` 决定，不读取交易日历；周末、节假日造成的行情缺口
 * 不产生额外语义，相邻两根 K 线分属不同交易日即视为一次交易日切换。
 */
import {
  tradingDayIndex,
  type ScriptMarketSession,
} from '@363045841yyt/klinechart-plot-contracts'

/** 交易日划分所需的会话字段；时间戳以外的配置不参与计算。 */
export type TradingDaySession = Pick<ScriptMarketSession, 'timeZone' | 'dayBoundary'>

/**
 * 创建交易日索引函数。
 *
 * @param session 市场会话；消费时区与 `dayBoundary`
 * @returns 时间戳 → 交易日索引；无效时间戳返回 NaN
 */
export function createTradingDayIndexer(
  session: TradingDaySession,
): (timestamp: number) => number {
  return (timestamp) => tradingDayIndex(timestamp, session)
}
