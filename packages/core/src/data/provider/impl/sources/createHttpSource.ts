/**
 * 用宿主实例的注册表装配 HTTP Provider。
 *
 * 传输、事件流与 fetch 都由组合根注入；源注册声明是否提供实时流，
 * 行情宿主不再替数据源选择连接实现。
 */
import { createSseTransport } from '@/data/stream/impl/sseTransport.js'
import type { EventStreamFactory, StreamTransports } from '@/data/stream/types.js'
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
  /** 后端未返回成交量单位时的兜底推断。 */
  readonly resolveVolumeUnit?: MarketDataProviderOptions['resolveVolumeUnit']
}

/**
 * 内置源的唯一 HTTP 装配实现。
 *
 * @param source - 数据源注册信息
 * @param registry - 宿主实例的注册表，用于读取生效地址
 * @param options - 宿主 fetch、事件流与能力配置
 * @returns 装配好的 Provider；实时通道由源注册声明的 `streams` 决定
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
  const { streams: declaredChannels, ...descriptor } = source
  const provider = createMarketDataProvider({
    source: descriptor,
    transport,
    ...(options.resolveVolumeUnit ? { resolveVolumeUnit: options.resolveVolumeUnit } : {}),
  })
  if (declaredChannels === undefined || declaredChannels.length === 0) return provider
  // 同一份 SSE 工厂按注册声明的通道挂载，键就是通道能力。
  const sse = createSseTransport(options.openEventStream, baseUrl)
  const streams: StreamTransports = {}
  for (const channel of declaredChannels) streams[channel] = sse
  return { ...provider, streams }
}
