// 行情协议公共入口：导出契约类型、HTTP 实现与通用 Provider 装配器

export type { HttpTransportOptions, ProtocolBaseUrl } from './impl/httpTransport.js'
export { createHttpMarketDataTransport, DEFAULT_V1_BASE_URL } from './impl/httpTransport.js'
export type { MarketDataProviderOptions } from './impl/provider.js'
export { createMarketDataProvider } from './impl/provider.js'
export type {
  MarketDataTransport,
  ProtocolBarCapability,
  ProtocolBarRequest,
  ProtocolBarSeries,
  ProtocolEnvelope,
  ProtocolErrorCode,
  ProtocolErrorEnvelope,
  ProtocolFootprintData,
  ProtocolFootprintRequest,
  ProtocolInstrumentCapabilities,
  ProtocolInstrumentDescriptor,
  ProtocolInstrumentReference,
  ProtocolInstrumentSearchRequest,
  ProtocolInstrumentSearchResult,
  ProtocolKLineItem,
  ProtocolSourceCapabilities,
  ProtocolSourceProbe,
  ProtocolSourceRejectionCode,
  ProtocolTimeShareDay,
  ProtocolTimeShareItem,
  ProtocolTimeShareRangeCapability,
  ProtocolTimeShareRangeRequest,
  ProtocolTimeShareRangeSeries,
  ProtocolTimeShareRequest,
  ProtocolTimeShareSeries,
  ProtocolTradingCalendar,
  ProtocolTradingCalendarRequest,
} from './types.js'
export {
  SOURCE_REJECTION_CODES,
  V2_ENDPOINTS,
  V2_PROTOCOL_NAME,
  V2_PROTOCOL_VERSION,
} from './types.js'
