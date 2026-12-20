/** 美股逐笔聚合数据源 Provider 的实例装配；只复用标准 HTTP 协议、SSE 与网络控制面。 */
import type { MarketDataProviderRegistry } from '../../registry.js'
import { dataSourceRegistry } from '../sourceRegistry.js'
import { createHttpSource, type HttpSourceOptions } from './createHttpSource.js'

/** 用注册表中的数据源元数据装配美股 Provider。 */
export function createUsstockMarketDataProvider(
  registry: MarketDataProviderRegistry,
  options: HttpSourceOptions,
) {
  return createHttpSource(dataSourceRegistry.usstock, registry, options)
}
