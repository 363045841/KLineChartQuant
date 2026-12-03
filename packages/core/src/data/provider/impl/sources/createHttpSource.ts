/**
 * 用宿主实例的注册表装配 HTTP Provider。
 *
 * 传输、事件流与 fetch 都由组合根注入；源注册声明是否提供实时流，
 * 行情宿主不再替数据源选择连接实现。
 */
import { createSseTransport } from '@/data/stream/impl/sseTransport.js'
import type { EventStreamFactory } from '@/data/stream/types.js'
import { createTradeDataSource } from '@/data/trades/impl/tradeSource.js'
import type { MarketDataProviderOptions } from '../../protocol/index.js'
import { createHttpMarketDataTransport, createMarketDataProvider } from '../../protocol/index.js'
import type { MarketDataProviderRegistry } from '../../registry.js'
import type { MarketDataProvider } from '../../types.js'
import type { DataSourceRegistration } from '../sourceRegistry.js'

/** 装配 HTTP 数据源所需的宿主能力；六个内置源共用同一份形状。 */
export interface HttpSourceOptions {
  /** 宿主 fetch，不允许回退到全局。 */
  readonly fetchImpl: typeof fetch
  /** 宿主事件流，K 线 SSE 与实时成交共用。 */
  readonly openEventStream: EventStreamFactory
  /** 是否同时装配成交流。 */
  readonly trades?: boolean
  /** 后端未返回成交量单位时的兜底推断。 */
  readonly resolveVolumeUnit?: MarketDataProviderOptions['resolveVolumeUnit']
}

/**
 * 内置源的唯一 HTTP 装配实现。
 *
 * @param source - 数据源注册信息
 * @param registry - 宿主实例的注册表，用于读取生效地址
 * @param options - 宿主 fetch、事件流与能力配置
 * @returns 装配好的 Provider；实时 K 线由源声明的 liveBars 决定是否启用
 */
export function createHttpSource(
  source: DataSourceRegistration,
  registry: MarketDataProviderRegistry,
  options: HttpSourceOptions,
): MarketDataProvider {
  const baseUrl = () => registry.getConfig(source.id).baseUrl ?? source.defaultBaseUrl ?? ''
  const transport = createHttpMarketDataTransport({
    baseUrl,
    fetchImpl: options.fetchImpl,
    sourceLabel: source.id,
  })
  const provider = createMarketDataProvider({
    source: { ...source },
    transport,
    ...(options.resolveVolumeUnit ? { resolveVolumeUnit: options.resolveVolumeUnit } : {}),
    ...(options.trades
      ? {
          trades: createTradeDataSource(
            source.id,
            transport,
            baseUrl,
            options.openEventStream,
          ),
        }
      : {}),
  })
  // SSE 传输始终挂载，报价等通道复用同一连接入口；K 线流是否启用由源声明的 liveBars 决定。
  return { ...provider, stream: createSseTransport(options.openEventStream, baseUrl) }
}
