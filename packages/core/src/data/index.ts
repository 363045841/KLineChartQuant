/** 数据层公共出口：导出行情 Provider、数据缓冲与配置工具，并副作用注册内置数据源。 */

export { DataBuffer } from './buffer/impl/dataBuffer.js'
export type { MarketDataCacheStats } from './buffer/types.js'
export type { LoadedTimeRange } from './buffer/types.js'
export * from './stream/index.js'
export * from './provider/impl/sources/index.js'
export * from './provider/index.js'
export * from './footprint/index.js'
