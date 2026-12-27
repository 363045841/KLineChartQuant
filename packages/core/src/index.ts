export * from './components/anchoredVwap/index.js'
export * from './components/crosshairSync/index.js'
export * from './components/footprint/index.js'
export * from './components/mtfOverlay/index.js'
export * from './components/multiChartGrid/index.js'
// ── Batch 5: Component data models ────────────────────────────────────────
export * from './components/volumeProfile/index.js'
export * from './controllers/index.js'
export {
  type BarsOptions,
  type BarsPage,
  type BarsPageRequest,
  type BarsSeries,
  createMarketDataService,
  type FootprintOptions,
  type FootprintSeriesHandle,
  type MarketDataService,
  resolveBarsSelection,
  type TimeShareOptions,
} from './data/service/index.js'
export type { SymbolSpec } from './data/symbolSpec.js'
// ── Batch 4: Independent business features ────────────────────────────────
export * from './engine/calculation/index.js'
export type { DrawingToolbarSnapshot } from './engine/drawing/index.js'
export { DEFAULT_DRAWING_TOOLBAR, DRAWING_SETTING_TAB } from './engine/drawing/index.js'
export { createIndicatorLayerId } from './engine/indicators/indicatorLayerNaming.js'
export {
  type IndicatorInputDisplay,
  type IndicatorMetadata,
  type IndicatorRuntimeDescriptor,
} from './engine/indicators/indicatorMetadata.js'
export {
  createPlotIndicatorDefinition,
  type IndicatorCandidate,
  type IndicatorCatalogCommit,
  type IndicatorCollector,
  type IndicatorCompiler,
  type IndicatorDefinitionLoader,
  type IndicatorDescriptor,
  type IndicatorDocumentIdentity,
  type IndicatorFailure,
  type IndicatorOrigin,
  type IndicatorPipelineReport,
  type IndicatorStage,
  logIndicatorFailure,
  type RegistrableIndicator,
  runIndicatorPipeline,
  type StageResult,
} from './engine/indicators/pipeline/index.js'
export {
  createDefinitionRegistry,
  type DefinitionRegistry,
} from './engine/indicators/registry/index.js'
// ── Batch 2: Framework-agnostic foundation ────────────────────────────────
export * from './engine/legend/index.js'
export type * from './engine/objects/index.js'
export type { AxisSide } from './engine/pane/axisGroups.js'
// 轴身份由 Pane 与量纲组派生；价格轴没有独立的对象稳定身份。
export { axisGroupId, createAxisConfig, priceAxisId } from './engine/pane/axisGroups.js'
export type {
  AxisBase,
  AxisConfig,
  AxisConfigMap,
  AxisConfiguration,
  AxisRangeConfig,
  AxisScaleConfig,
  AxisWorkspaces,
  ObjectAxesApi,
  ObjectAxisSpec,
  PaneAxisSpec,
} from './engine/pane/axisTypes.js'
// 外部来源注册"产出 Plot 的指标"时，用该工厂绑定通用 Plot Layer。
export { plotRenderer as createPlotIndicatorRenderer } from './engine/plots/impl/plotDefinition.js'
export type {
  ArrowPlot,
  CharPlot,
  IndicatorPlotDefinition,
  IndicatorSeries,
  Plot,
  PlotFill,
  PlotPoint,
  PlotRenderState,
  ShapePlot,
} from './engine/plots/types.js'
export { PlotKind, ShapeLocation, ShapeSize, ShapeStyle } from './engine/plots/types.js'
export {
  type GetTitleInfoFn,
  type IndicatorRendererOptions,
  type RenderableIndicator,
  type RendererFactory,
} from './engine/renderers/Indicator/types.js'
export {
  createMarketRuntime,
  type MarketRuntime,
  type MarketRuntimeOptions,
} from './engine/runtime/index.js'
// ── Batch 1: Error taxonomy ───────────────────────────────────────────────
export {
  AGENT_RUNTIME_ERROR_CODES,
  AGENT_TOOL_ERROR_CODES,
  type AgentErrorViewCode,
  type AgentRuntimeErrorCode,
  type AgentToolErrorCode,
  createMarketDataError,
  createMissingSessionError,
  ERROR_CODES,
  GENERIC_ERROR_CODES,
  isAgentRuntimeErrorCode,
  isAgentToolErrorCode,
  isKLineChartError,
  KLineChartError,
  type KLineChartErrorCode,
  type KLineChartErrorOptions,
  MARKET_QUERY_ERROR_CODES,
} from './errors.js'
export {
  type FormatErrorOptions,
  formatKLineChartError,
  getRecoveryHint,
  isAgentErrorViewCode,
  isKLineChartErrorCode,
} from './errors-help.js'
export * from './features/agent/index.js'
export * from './features/alerts/index.js'
export * from './features/input/index.js'
export type { ChartSettings } from './foundation/config/chartSettings.js'
export * from './foundation/config/marketSession/marketSessionRegistry.js'
export * from './foundation/config/marketSession/resolveSymbolMarketSession.js'
export type { AxisBinding } from './foundation/geometry/axisBinding.js'
export type { FrameCoordinates } from './foundation/geometry/frameCoordinates.js'
export * from './foundation/persistence/index.js'
export { makePluginLayerId } from './foundation/plugin/impl/rendererLayerId.js'
export type { Plugin, PluginConfig, PluginHost, RenderContext } from './foundation/plugin/types.js'
export * from './foundation/reactivity/index.js'
export * from './foundation/settings/index.js'
export * from './foundation/time/index.js'
export * from './foundation/tokens/index.js'
export { type Clock, systemClock } from './foundation/utils/clock.js'
export * from './foundation/utils/rendererCapability.js'
export type { MarketSessionConfig, OpenTimeRange } from './foundation/utils/sessionTimeLabels.js'
export { generateUUID } from './foundation/utils/uuid.js'
export type * from './rendering/render/index.js'
// ── Batch 3: Scene abstraction (depends on render) ────────────────────────
export * from './rendering/scene/index.js'
export * from './scale/index.js'
