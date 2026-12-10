/**
 * 会话级计算行情：按脚本请求从统一行情服务读取历史，不持有缓存或订阅。
 *
 * 实时性由计算频率保证；需要更早历史时由读取器向前分页。
 */
import type {
  IndicatorBarsRequest,
  OptionHistoricalRequest,
  OptionLevelsRequest,
  OptionVolHistoryRequest,
} from '@363045841yyt/klinechart-plot-contracts'
import { createScriptTimeContext } from '@/engine/data/series/scriptTimeContext.js'
import { resolveOptionUnderlying } from '@/foundation/config/optionUnderlying.js'
import type { MarketDataService } from '@/data/service/types.js'
import type { MarketSessionRegistry } from '@/foundation/config/marketSession/marketSessionRegistry.js'
import type { CalculationMarketData } from '../../types.js'
import type { OptionFeed } from '../types.js'
import { readIndicatorBars } from './readIndicatorBars.js'

/**
 * 创建会话级计算行情；生命周期随共享运行时。
 *
 * @param data 统一行情服务
 * @param sessions 市场时段表
 * @param feed 宿主注入的期权数据端；未注入时由运行时归一化成空端口
 * @returns 按一次计算产出脚本可见的行情上下文
 */
export function createCalculationMarket(
  data: MarketDataService,
  sessions: MarketSessionRegistry,
  feed: OptionFeed,
): CalculationMarketData {
  return (bars, session) => {
    const symbol = session === undefined ? '' : session.instrument.symbol
    return Object.freeze({
      symbol,
      // 图表品种映射到的期权标的；没有映射时为 null，脚本据此判定本图没有期权数据。
      optionUnderlying: resolveOptionUnderlying(symbol),
      ...(session === undefined || session.instrument.tickSize === undefined
        ? {}
        : { tickSize: session.instrument.tickSize }),
      ...(session === undefined ? {} : { time: createScriptTimeContext(session, sessions) }),
      loadBars: (request: IndicatorBarsRequest, signal?: AbortSignal) =>
        readIndicatorBars({ data, sessions }, bars, request, session ?? null, signal),
      loadOptionLevels: (request: OptionLevelsRequest, signal?: AbortSignal) =>
        feed.loadLevels(request, signal),
      loadOptionVolHistory: (request: OptionVolHistoryRequest, signal?: AbortSignal) =>
        feed.loadVolHistory(request, signal),
      loadOptionHistorical: (request: OptionHistoricalRequest, signal?: AbortSignal) =>
        feed.loadHistorical(request, signal),
    })
  }
}
