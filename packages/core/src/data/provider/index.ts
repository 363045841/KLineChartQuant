/** 统一行情领域模型公共入口。 */

export { createMarketDataHost } from '../management/context.js'
export type {
  MarketConnection,
  MarketDataConfiguration,
  MarketDataContextDeps,
  MarketProviderHealth,
  MarketRegistryState,
  MarketSourceView,
} from '../management/index.js'
export { MarketDataContext } from '../management/index.js'
export {
  CONNECTOR_NETWORK_ENDPOINTS,
  createHttpConnectorNetworkClient,
  isConnectorNetworkConfig,
  isConnectorNetworkTestResult,
} from '../connector/index.js'
export type {
  ConnectorNetworkClient,
  ConnectorNetworkConfig,
  ConnectorNetworkTestResult,
  ConnectorNetworkTestStage,
  ConnectorProxyEndpoint,
  ConnectorProxyScheme,
  DirectConnectorNetworkConfig,
  EnvironmentConnectorNetworkConfig,
  HttpConnectorNetworkClientOptions,
  ManualConnectorNetworkConfig,
} from '../connector/index.js'
export type {
  StreamBar,
  StreamChannel,
  StreamClose,
  StreamErrorCode,
  StreamEvent,
  StreamFrame,
  StreamRegistry,
  StreamPhase,
  StreamQuote,
  StreamRequest,
  StreamStatus,
  StreamSubscription,
  StreamSubscriptionRequest,
  StreamTransport,
  StreamTransportFactory,
  StreamTransportHandlers,
  StreamTransports,
} from '../stream/index.js'
export { STREAM_ERROR_CODES } from '../stream/index.js'
export type {
  EventStream,
  EventStreamFactory,
  EventStreamHandlers,
} from '../stream/types.js'
export type { SymbolSpec } from '../symbolSpec.js'
export { isSymbolSpec } from '../symbolSpecGuard.js'
export {
  supportedBarPeriods,
  supportsStreamChannel,
  supportsTimeShare,
} from './capability.js'
export { SourceRouter, SourceRoutingError } from './impl/router.js'
export type { DataSourceRegistration } from './impl/sourceRegistry.js'
export { dataSourceRegistry } from './impl/sourceRegistry.js'
export type {
  InstrumentLookupRequest,
  InstrumentSearchRequest,
  InstrumentSearchResult,
} from './instrumentSearch.js'
export { lookupInstrumentsBySymbol, searchInstruments } from './instrumentSearch.js'
export {
  migrateLegacyInstrument,
  migrateLegacyPeriod,
  migrateLegacySymbolSpec,
} from './legacyPeriods.js'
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
} from './protocol/index.js'
export {
  createHttpMarketDataTransport,
  createMarketDataProvider,
  DEFAULT_V1_BASE_URL,
  SOURCE_REJECTION_CODES,
  V2_ENDPOINTS,
  V2_PROTOCOL_NAME,
  V2_PROTOCOL_VERSION,
} from './protocol/index.js'
export { isErrorEnvelope, isSuccessEnvelope } from './protocol/generated.js'
export { MarketDataProviderRegistry } from './registry.js'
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
  OptionCapability,
  OptionDataSource,
  ProviderRef,
  ProviderTimeShareSeries,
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
  TradingCalendar,
  TradingCalendarDataSource,
  TradingCalendarQuery,
  TradingDate,
  VolumeUnit,
} from './types.js'
export {
  BAR_AGGREGATIONS,
  INSTRUMENT_TYPES,
  InstrumentType,
  isKLineAdjustment,
  isKLinePeriod,
  KLINE_ADJUSTMENTS,
  KLineAdjustment,
  KLinePeriod,
  KNOWN_INSTRUMENT_TYPES,
  NY_CLOSE_BAR_AGGREGATION,
  ORIGINAL_BAR_AGGREGATION,
  UTC_BAR_AGGREGATION,
} from './types.js'
