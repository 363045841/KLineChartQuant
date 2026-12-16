/**
 * 脚本可见的市场上下文只有一个构造入口：计算层与图表临时计算共用它。
 *
 * 期权 reader 也在这里由行情服务解析，避免两处各自拼装导致漂移。
 */
import type {
  IndicatorBarsRequest,
  IndicatorMarketContext,
} from '@363045841yyt/klinechart-plot-contracts'
import type { MarketDataService } from '@/data/service/types.js'
import type { MarketSessionRegistry } from '@/foundation/config/marketSession/marketSessionRegistry.js'
import type { KLineData } from '@/foundation/types/price.js'
import { createScriptTimeContext } from '@/engine/data/series/scriptTimeContext.js'
import type { ScriptMarketIdentity } from '@/engine/data/series/types.js'
import { readIndicatorBars } from './readIndicatorBars.js'

/**
 * 构造一次计算使用的市场上下文。
 *
 * @param data 统一行情服务
 * @param sessions 市场时段表
 * @param session 本次计算的会话身份；缺少时只保留空 symbol 与 null 期权
 * @param bars 本次计算的主图快照
 * @returns 冻结的脚本市场上下文
 */
export function createIndicatorMarketContext(
  data: MarketDataService,
  sessions: MarketSessionRegistry,
  session: ScriptMarketIdentity | undefined,
  bars: readonly KLineData[],
): IndicatorMarketContext {
  const symbol = session === undefined ? '' : session.instrument.symbol
  return Object.freeze({
    symbol,
    option: data.optionFor(symbol),
    ...(session === undefined || session.instrument.tickSize === undefined
      ? {}
      : { tickSize: session.instrument.tickSize }),
    ...(session === undefined ? {} : { time: createScriptTimeContext(session, sessions) }),
    loadBars: (request: IndicatorBarsRequest, signal?: AbortSignal) =>
      readIndicatorBars({ data, sessions }, bars, request, session ?? null, signal),
  })
}
