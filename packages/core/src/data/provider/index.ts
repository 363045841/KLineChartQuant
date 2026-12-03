/** 统一行情领域模型公共入口。 */

export { createMarketDataHost } from '../management/context.js'
export type {
  MarketConnection,
  MarketDataConfiguration,
  MarketProviderHealth,
  MarketRegistryState,
} from '../management/index.js'
export { MarketDataContext } from '../management/index.js'
export type {
  StreamBar,
  StreamChannel,
  StreamClose,
  StreamErrorCode,
  StreamEvent,
  StreamFrame,
  StreamHub,
  StreamPhase,
  StreamQuote,
  StreamRequest,
  StreamStatus,
  StreamSubscription,
  StreamSubscriptionRequest,
  StreamTransport,
  StreamTransportFactory,
  StreamTransportHandlers,
} from '../stream/index.js'
export { STREAM_ERROR_CODES } from '../stream/index.js'
export type {
  InstrumentLookupRequest,
  InstrumentSearchRequest,
  InstrumentSearchResult,
} from './instrumentSearch.js'
export { lookupInstrumentsBySymbol, searchInstruments } from './instrumentSearch.js'
export { MarketDataProviderRegistry } from './registry.js'
export { SourceRouter, SourceRoutingError } from './impl/router.js'
export {
  supportsLiveBars,
  supportsTimeShare,
} from './capability.js'
export type { DataSourceRegistration } from './impl/sourceRegistry.js'
export { dataSourceRegistry } from './impl/sourceRegistry.js'
export type {
  HttpTransportOptions,
  MarketDataProviderOptions,
  MarketDataTransport,
  ProtocolBarCapability,
  ProtocolBarRequest,
  ProtocolBarSeries,
  ProtocolBaseUrl,
  ProtocolEnvelope,
  ProtocolErrorCode,
  ProtocolErrorEnvelope,
  ProtocolHistoryCoverage,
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
} from './protocol/index.js'
export type {
  EventStream,
  EventStreamFactory,
  EventStreamHandlers,
} from '../stream/types.js'
export {
  createHttpMarketDataTransport,
  createMarketDataProvider,
  DEFAULT_V1_BASE_URL,
  SOURCE_REJECTION_CODES,
  V1_ENDPOINTS,
  V1_PROTOCOL_NAME,
  V1_PROTOCOL_VERSION,
} from './protocol/index.js'
export type {
  BarAggregation,
  BarCapability,
  BarDataSource,
  BarQuery,
  BarSeries,
  BarsRequest,
  DataSourceDescriptor,
  DataSourceInstrument,
  HistoryPage,
  HistoryRequest,
  InstrumentCapabilities,
  InstrumentCatalog,
  InstrumentDescriptor,
  InstrumentRef,
  InstrumentSearchQuery,
  MarketDataErrorCode,
  MarketDataFailure,
  MarketDataProvider,
  MarketDataSource,
  MarketDataSourceConfig,
  MarketDataSourceConfigPatch,
  MarketDataSourceStatus,
  ProviderRef,
  RoutedMarketData,
  SourceCapabilities,
  SourceCapabilityQuery,
  SourceProbeResult,
  SourceRouteAttempt,
  SourceRouterBarsRequest,
  SourceRouterInstrumentIdentity,
  SourceRouterTimeShareRangeRequest,
  SourceRouterTimeShareRequest,
  TimeShareDataSource,
  TimeShareDay,
  TimeShareQuery,
  TimeShareRange,
  TimeShareRangeCapability,
  TimeShareRangeDataSource,
  TimeShareRangeQuery,
  ProviderTimeShareSeries,
  TradingCalendar,
  TradingCalendarDataSource,
  TradingCalendarQuery,
  TradingDate,
  VolumeUnit,
} from './types.js'
export {
  ALIGNED_BAR_AGGREGATION,
  BAR_AGGREGATIONS,
  EUROPE_TRADITIONAL_BAR_AGGREGATION,
  INSTRUMENT_TYPES,
  InstrumentType,
  isKLineAdjustment,
  isKLinePeriod,
  KLINE_ADJUSTMENTS,
  KLINE_PERIODS,
  KLineAdjustment,
  KLinePeriod,
  KNOWN_INSTRUMENT_TYPES,
  ORIGINAL_BAR_AGGREGATION,
} from './types.js'
export {
  migrateLegacyInstrument,
  migrateLegacyPeriod,
  migrateLegacySymbolSpec,
} from './legacyPeriods.js'
export { isSymbolSpec } from '../symbolSpecGuard.js'
export type { SymbolSpec } from '../symbolSpec.js'
