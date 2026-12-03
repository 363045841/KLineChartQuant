/** GOTDX Provider 的实例装配；实时连接由 Provider 声明，注册顺序见 builtinProviders.ts。 */
import type { MarketDataProviderRegistry } from '../../registry.js'
import { dataSourceRegistry } from '../sourceRegistry.js'
import { createHttpSource, type HttpSourceOptions } from './createHttpSource.js'

/** 主市场 A 股/指数提供 SSE 实时 K 线；源注册在 sourceRegistry 中声明 liveBars。 */
export function createGotdxMarketDataProvider(
  registry: MarketDataProviderRegistry,
  options: HttpSourceOptions,
) {
  return createHttpSource(dataSourceRegistry.gotdx, registry, options)
}
