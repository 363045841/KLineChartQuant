/**
 * Node 入口：只导出不含图表的运行时模块。
 *
 * 图表、渲染、控制器与所有宿主适配器都不在这里。`tsconfig.node.json` 以
 * `lib: ["ESNext"]` 编译本文件，任何被拖进来的 DOM 类型都会让构建失败。
 */

export { createMarketDataHost, MarketDataContext } from './data/management/context.js'
export { installBuiltinProviders } from './data/provider/impl/sources/builtinProviders.js'
export { createBuiltinMarketDataContext } from './data/provider/impl/sources/createBuiltinContext.js'
export type { HttpSourceOptions } from './data/provider/impl/sources/createHttpSource.js'
export type {
  InstrumentLookupRequest,
  InstrumentSearchRequest,
  InstrumentSearchResult,
} from './data/provider/instrumentSearch.js'
export {
  lookupInstrumentsBySymbol,
  matchesInstrumentFilter,
  searchInstruments,
} from './data/provider/instrumentSearch.js'
export { MarketDataProviderRegistry } from './data/provider/registry.js'
export type { InstrumentDescriptor, KnownInstrumentType } from './data/provider/types.js'
export {
  isKLineAdjustment,
  isKLinePeriod,
  KLINE_ADJUSTMENTS,
  KLINE_PERIODS,
  KNOWN_INSTRUMENT_TYPES,
  ORIGINAL_BAR_AGGREGATION,
} from './data/provider/types.js'
export {
  migrateLegacyInstrument,
  migrateLegacyPeriod,
  migrateLegacySymbolSpec,
} from './data/provider/legacyPeriods.js'
export type { BarsPage } from './data/service/index.js'
export type { EventStream, EventStreamFactory, EventStreamHandlers } from './data/stream/types.js'
export type { SymbolSpec } from './data/symbolSpec.js'
export { isInstrumentDescriptor, isSymbolSpec } from './data/symbolSpecGuard.js'
export type {
  IndicatorMetadata,
  IndicatorRuntimeDescriptor,
  TitleInfo,
} from './engine/indicators/indicatorMetadata.js'
export { createPlotIndicatorDefinition } from './engine/indicators/pipeline/impl/createPlotDefinition.js'
export type {
  IndicatorCandidate,
  IndicatorCollector,
  IndicatorCompiler,
  IndicatorDescriptor,
  IndicatorFailure,
  IndicatorPipelineReport,
  IndicatorStage,
  RegistrableIndicator,
  StageResult,
} from './engine/indicators/pipeline/index.js'
export { logIndicatorFailure, runIndicatorPipeline } from './engine/indicators/pipeline/index.js'
export type {
  IndicatorSeriesView,
  IndicatorSeriesViewColumn,
  IndicatorSeriesViewHLine,
  IndicatorSeriesViewObject,
} from './engine/indicators/projection/types.js'
export { createDefinitionRegistry } from './engine/indicators/registry/impl/createDefinitionRegistry.js'
export type { DefinitionRegistry } from './engine/indicators/registry/types.js'
export type { IndicatorSeriesReaderOptions } from './engine/indicators/series/impl/createSeriesReader.js'
export { createIndicatorSeriesReader } from './engine/indicators/series/impl/createSeriesReader.js'
export type {
  IndicatorSeriesReader,
  IndicatorSeriesReadRequest,
  IndicatorSeriesReadResult,
} from './engine/indicators/series/types.js'
export { createMarketRuntime } from './engine/runtime/impl/createMarketRuntime.js'
export type { MarketRuntime, MarketRuntimeOptions } from './engine/runtime/types.js'
export { NO_OPTION_FEED, type OptionFeed } from './engine/calculation/market/types.js'
export {
  ERROR_CODES,
  GENERIC_ERROR_CODES,
  INDICATOR_SERIES_ERROR_CODES,
  KLineChartError,
} from './errors.js'
export type { AlertRuntimeOptions } from './features/alerts/impl/createAlertRuntime.js'
export { createAlertRuntime } from './features/alerts/impl/createAlertRuntime.js'
export { createAlertService } from './features/alerts/impl/createAlertService.js'
export { isScriptAlertFrequency } from '@363045841yyt/klinechart-plot-contracts'
export type { MemoryAlertStoreOptions } from './features/alerts/impl/memoryStore.js'
export { createMemoryAlertStore } from './features/alerts/impl/memoryStore.js'
export type {
  AlertChannel,
  AlertDraft,
  AlertFrequency,
  AlertRule,
  AlertRuleId,
  AlertRuleRepository,
  AlertService,
  AlertStatus,
  AlertStore,
  AlertTrigger,
  AlertTriggerDraft,
  AlertTriggerRepository,
  AlertTriggerWindow,
} from './features/alerts/types.js'
export { createDocumentStore } from './foundation/persistence/impl/documentStore.js'
export { createMemoryDocumentStore } from './foundation/persistence/impl/memoryDocumentStore.js'
export type {
  CreateDocumentStoreOptions,
  DocumentDriver,
  DocumentKey,
  DocumentStore,
  DocumentTransaction,
  PersistenceCodec,
} from './foundation/persistence/types.js'
export type { ReadonlySignal } from './foundation/reactivity/signal.js'
export type { KLineData, TimeShareData } from './foundation/types/bar.js'
export type { Clock } from './foundation/utils/clock.js'
export { systemClock } from './foundation/utils/clock.js'
export { generateUUID } from './foundation/utils/uuid.js'
