import { sourceServes } from '@/data/provider/capability.js'
import { lookupInstrumentsBySymbol, searchInstruments } from '@/data/provider/instrumentSearch.js'
import type { MarketDataProviderRegistry } from '@/data/provider/registry.js'
import type { MarketDataProvider, SourceCapabilities } from '@/data/provider/types.js'
import type { ChartOptions, ViewportState as EngineViewportState } from '@/engine/chart/index.js'
import { Chart } from '@/engine/chart/index.js'
import {
  createIndicatorTimelineProjection,
  projectIndicatorSeries,
} from '@/engine/indicators/projection/impl/indicatorTimelineProjection.js'
import { loadBuiltinIndicators } from '@/engine/indicators/registerBuiltins.js'
import { extractTemplate } from '@/engine/indicatorTemplate/impl/templateExtract.js'
import { IndicatorTemplateManager } from '@/engine/indicatorTemplate/impl/templateManager.js'
import { collectLayoutIndicatorIds } from '@/engine/layout/impl/layoutIndicators.js'
import { LayoutManager } from '@/engine/layout/impl/layoutManager.js'
import { layoutSymbolFromSpec } from '@/engine/layout/impl/layoutSymbol.js'
import { MAIN_PANE_ID } from '@/engine/pane/types.js'
import { isIndicatorSeries } from '@/engine/plots/impl/readPlotState.js'
import { CONTROLLER_ERROR_CODES, KLineChartError } from '@/errors.js'
import { formatDrawingAnchorTime } from '@/features/agent/impl/drawingAnchorTime.js'
import {
  type ChartAgentDrawingScope,
  type ChartAgentMarketCapability,
  type ChartAgentMarketSource,
  createChartAgentComparisonCommands,
  createChartAgentController,
  createChartAgentDrawingCommands,
  createChartAgentIndicatorCommands,
  createChartAgentMarketQueries,
  createChartAgentToolDeps,
  createMarketDataTextFormatter,
  createUnwiredScripts,
} from '@/features/agent/index.js'
import { normalizeSettings } from '@/foundation/config/chartSettings.js'
import { computed, type ReadonlySignal } from '@/foundation/reactivity/index.js'
import { createDefaultRendererHost, type RendererBackend } from '@/rendering/render/index.js'
import { createIndicatorCatalog } from '../../indicatorCatalog/index.js'
import type {
  ChartController,
  ChartMountOptions,
  ChartViewport,
  InteractionSnapshot,
  PaneSpec,
  SymbolInfo,
} from '../types.js'
import { DEFAULT_OPTS } from './controllerDefaults.js'
import { createChartMethods } from './createChartMethods.js'
import { createDataMethods } from './createDataMethods.js'
import { createDrawingMethods } from './createDrawingMethods.js'
import { mountChartDom } from './mountChartDom.js'

// engine 侧视口模型 → controller 公开模型的字段投影。
function mapViewportState(vp: EngineViewportState): ChartViewport {
  return {
    zoomLevel: vp.zoomLevel,
    plotWidth: vp.plotWidth,
    plotHeight: vp.plotHeight,
    dpr: vp.dpr,
    visibleFrom: vp.visibleFrom,
    visibleTo: vp.visibleTo,
    kWidth: vp.kWidth,
    kGap: vp.kGap,
  }
}

/**
 * 行情工具的源视图。
 *
 * 品种查询与行情各有自己的源集合：查询只看参与目录搜索的源，行情按能力筛选。
 * 工具描述、source 校验与路由都读这一份，避免出现三套不一致的答案。
 */
function listAgentMarketSources(
  registry: MarketDataProviderRegistry,
  observed: (source: string) => SourceCapabilities | undefined,
  capability: ChartAgentMarketCapability,
): ReadonlyArray<ChartAgentMarketSource> {
  if (capability === 'instrument') {
    return registry.getSearchableByPriority().map(describeSource)
  }
  // 声明优先（Connector 的观测覆盖注册声明）；没有声明的源按已装配的取数模块判断。
  const providers = registry.getEnabledByPriority().filter((provider) => {
    const verdict = sourceServes(
      { source: observed(provider.source.id) ?? provider.source.capabilities },
      { capability },
    )
    return verdict === 'yes' || (verdict === 'unknown' && hasFetchModule(provider, capability))
  })
  return providers.map(describeSource)
}

/** 源描述只保留 Agent 可见的标识与说明。 */
function describeSource(provider: MarketDataProvider): ChartAgentMarketSource {
  return {
    id: provider.source.id,
    ...(provider.source.description === undefined
      ? {}
      : { description: provider.source.description }),
  }
}

/** 未声明能力的源是否装配了对应取数模块。 */
function hasFetchModule(
  provider: MarketDataProvider,
  capability: Exclude<ChartAgentMarketCapability, 'instrument'>,
): boolean {
  return capability === 'bars' ? provider.bars !== undefined : provider.timeShare !== undefined
}

export async function createChartController(opts: ChartMountOptions): Promise<ChartController> {
  if (!opts) {
    throw new KLineChartError(
      CONTROLLER_ERROR_CODES.CONFIG_INVALID,
      '[createChartController] opts is required',
    )
  }
  if (!opts.container) {
    throw new KLineChartError(
      CONTROLLER_ERROR_CODES.CONFIG_INVALID,
      '[createChartController] opts.container must be a non-null HTMLElement',
    )
  }

  // 系统图层随图表创建；布局先恢复配置，再按需加载引用的指标实现。
  if (opts.indicatorLoading === 'all') await loadBuiltinIndicators(opts.runtime.definitions)

  // 共享运行时由宿主创建：图表只消费，不拥有计算与警报。
  const runtime = opts.runtime
  const marketContext = runtime.market
  const indicatorCatalog = createIndicatorCatalog(runtime.definitions)

  const initialZoomLevel = opts.initialZoomLevel ?? DEFAULT_OPTS.initialZoomLevel
  const zoomLevelCount = opts.zoomLevels ?? DEFAULT_OPTS.zoomLevels
  const chartOptions: ChartOptions = {
    yPaddingPx: opts.yPaddingPx ?? DEFAULT_OPTS.yPaddingPx,
    rightAxisWidth: opts.rightAxisWidth ?? DEFAULT_OPTS.rightAxisWidth,
    leftAxisWidth: opts.leftAxisWidth ?? DEFAULT_OPTS.leftAxisWidth,
    bottomAxisHeight: opts.bottomAxisHeight ?? DEFAULT_OPTS.bottomAxisHeight,
    minKWidth: opts.minKWidth ?? DEFAULT_OPTS.minKWidth,
    maxKWidth: opts.maxKWidth ?? DEFAULT_OPTS.maxKWidth,
    priceLabelWidth: opts.priceLabelWidth ?? DEFAULT_OPTS.priceLabelWidth,
    panes: [{ id: MAIN_PANE_ID, ratio: 1 }],
    paneGap: 0,
    zoomLevels: zoomLevelCount,
    initialZoomLevel,
  }

  /** 挂载 DOM 与图表；失败时释放会话，不留下半截所有权。 */
  async function mountChart(): Promise<{
    mounted: ReturnType<typeof mountChartDom>
    chart: Chart
  }> {
    let mounted: ReturnType<typeof mountChartDom> | undefined
    try {
      mounted = mountChartDom(opts)
      const initialSettings = normalizeSettings({
        ...opts.settings,
        ...(opts.theme && { theme: opts.theme }),
      })
      const rendererHost = await createDefaultRendererHost(
        initialSettings.rendererBackend as RendererBackend,
      )
      const chart = new Chart(
        {
          container: mounted.container,
          scrollContent: mounted.scrollContent,
          canvasLayer: mounted.canvasLayer,
          rightAxisLayer: mounted.rightAxisLayer,
          leftAxisLayer: mounted.leftAxisLayer,
          xAxisCanvas: mounted.xAxisCanvas,
        },
        chartOptions,
        {
          rendererHost,
          initialSettings,
          calculationHub: runtime.calculation,
          marketSessionRegistry: runtime.marketSessions,
          definitions: runtime.definitions,
          marketDataContext: runtime.market,
          data: runtime.data,
        },
      )
      return { mounted, chart }
    } catch (error) {
      mounted?.cleanup()
      throw error
    }
  }

  const { mounted, chart } = await mountChart()

  if (import.meta.env?.MODE !== 'production' && typeof window !== 'undefined') {
    ;(window as Window & { __chart?: Chart }).__chart = chart
  }

  const viewport = computed(() => mapViewportState(chart.viewport()))
  const indicators = computed(() => chart.indicators.instances())
  const subPanes = computed(() => chart.indicators.subPanes())
  const themeSignal: ReadonlySignal<'light' | 'dark'> = chart.theme.effective
  const selectedDrawingIds: ReadonlySignal<ReadonlyArray<string>> = chart.drawing.selectedIds
  const globalDrawingLock: ReadonlySignal<boolean> = chart.drawing.globalLock
  const paneRatios: ReadonlySignal<Readonly<Record<string, number>>> = chart.paneRatios
  const paneLayout: ReadonlySignal<ReadonlyArray<PaneSpec>> = chart.paneLayout
  const interactionState: ReadonlySignal<InteractionSnapshot> = chart.interactionState
  const symbolCatalog: ReadonlySignal<ReadonlyArray<SymbolInfo>> = chart.symbolCatalog

  let disposed = false
  const isDisposed = () => disposed
  const dataMethods = createDataMethods(chart, isDisposed)
  let scheduleSettingsAutoSave = () => {}
  const drawingMethods = createDrawingMethods(chart, isDisposed, () => scheduleSettingsAutoSave())
  const chartMethods = createChartMethods(chart, runtime.definitions, isDisposed)
  let mountSymbol = opts.symbols?.[0]
  const layoutManager = new LayoutManager(
    {
      exportLayout: () => chart.exportLayout(),
      captureCurrentView: () => chart.captureCurrentView(),
      createLayout: () => chart.createLayout(),
      // 布局只提交状态；指标定义异步加载，行情与视口由图表层自行补齐。
      applyLayout: (document) => {
        if (isDisposed()) throw new Error('图表已销毁')
        drawingMethods.cancelDrawingSettingsPreview()
        const initialSymbol = mountSymbol
        mountSymbol = undefined
        void chart.applyLayout(
          initialSymbol
            ? {
                ...document,
                currentSymbol: layoutSymbolFromSpec(initialSymbol),
                unreadableSymbol: undefined,
              }
            : document,
          initialSymbol,
        )
        void runtime.definitions
          .load(collectLayoutIndicatorIds(document))
          .catch((error: unknown) => {
            // biome-ignore lint/suspicious/noConsole: 定义加载失败必须留下可诊断记录
            console.error('[ChartController] layout indicator definitions failed', error)
          })
        chart.drawingCommands.history.reset()
      },
    },
    {
      restore: opts.layoutRestore !== false,
      storageId: opts.layoutStorageId,
      legacyLayoutSymbol: opts.legacyLayoutSymbol,
    },
  )
  scheduleSettingsAutoSave = () => layoutManager.scheduleAutoSave()
  await layoutManager.initialize()
  if (mountSymbol) {
    const initialSymbol = mountSymbol
    mountSymbol = undefined
    await chart.setPrimaryMarket(initialSymbol)
  }
  if (opts.symbols && opts.symbols.length > 1) chart.setComparisonSpecs(opts.symbols)

  // 指标模板与布局分开存储：模板描述「用了哪些指标」，布局描述整张图表的快照。
  const templateManager = new IndicatorTemplateManager({
    extractIndicators: () => extractTemplate(chart.exportIndicatorWorkspaces()),
    applyIndicators: (workspaces) => {
      if (isDisposed()) throw new Error('图表已销毁')
      chart.applyIndicatorTemplate(workspaces)
    },
    userIndicatorConfigurations: chart.uiState.indicatorConfigurations,
    loadIndicators: (indicatorIds) => runtime.definitions.load(indicatorIds),
    definitions: runtime.definitions,
  })
  await templateManager.initialize().catch((error: unknown) => {
    console.error('[ChartController] Indicator template initialization failed', error)
  })
  const layoutSubscriptions = [
    chart.selection.spec.subscribe(() => layoutManager.scheduleAutoSave(true)),
    ...[
      chart.layoutInputs.indicatorWorkspaces,
      chart.layoutInputs.favoriteIndicatorIds,
      chart.layoutInputs.paneWorkspaces,
      chart.layoutInputs.settings,
      chart.layoutInputs.systemObjects,
    ].map((signal) => signal.subscribe(() => layoutManager.scheduleAutoSave())),
    // 设置预览会逐次写图元；事务结束才允许自动保存，避免中间态落盘。
    chart.layoutInputs.drawings.subscribe(() => {
      if (drawingMethods.isDrawingSettingsPreviewing()) return
      layoutManager.scheduleAutoSave()
    }),
    // 价格轴与视口在手势内逐帧变化：静止后先记录当前视口，再比较布局。
    ...[chart.uiState.paneRanges, chart.navigation].map((signal) =>
      signal.subscribe(() => layoutManager.scheduleCoalescedAutoSave()),
    ),
  ]

  const marketRegistry = marketContext.registry
  const marketFormatter = createMarketDataTextFormatter()
  // 窗格身份只来自布局：行号是唯一坐标，指标实例身份不参与落点解析。
  const layoutPanes = () => chart.panes.getLayoutSpecs()
  const readPaneRow = (paneId: string): number | null => {
    const index = layoutPanes().findIndex((pane) => pane.id === paneId)
    return index < 0 ? null : index
  }
  /** 图表时区：图元时间读写都用它，不跟随宿主本地时区。 */
  const chartTimezone = (): string => chart.activeBuffer().timezone ?? 'UTC'
  const drawingScope = (): ChartAgentDrawingScope => ({
    rows: layoutPanes().map((pane) => pane.id),
    period: chart.selection.period.peek(),
    timezone: chartTimezone(),
    workspace: chart.drawing.getWorkspaceId(),
  })
  const formatAnchorTime = (timestamp: number): string =>
    formatDrawingAnchorTime(timestamp, chartTimezone())
  const rawMarket = chart.getMarketData()
  // 回放激活期间拦截 Agent 行情与指标序列查询，避免泄露截断点之后的未来数据。
  const replayGuardedMarket: Pick<
    typeof rawMarket,
    'queryBarsWindow' | 'queryTimeShare' | 'queryTimeShareRange'
  > = {
    queryBarsWindow: async (request) => {
      const result = await rawMarket.queryBarsWindow(request)
      const cutoff = chart.replayCutoff.peek()
      if (cutoff === null) return result
      return {
        ...result,
        series: {
          ...result.series,
          data: result.series.data.filter((bar) => bar.timestamp <= cutoff),
        },
      }
    },
    queryTimeShare: async (request) => {
      const result = await rawMarket.queryTimeShare(request)
      const cutoff = chart.replayCutoff.peek()
      if (cutoff === null) return result
      return {
        ...result,
        series: {
          ...result.series,
          data: result.series.data.filter((point) => point.timestamp <= cutoff),
        },
      }
    },
    queryTimeShareRange: async (request) => {
      const result = await rawMarket.queryTimeShareRange(request)
      const cutoff = chart.replayCutoff.peek()
      if (cutoff === null) return result
      return {
        ...result,
        range: {
          ...result.range,
          days: result.range.days.map((day) => ({
            ...day,
            data: day.data.filter((point) => point.timestamp <= cutoff),
          })),
        },
      }
    },
  }
  const replayGuardedIndicatorFacade = {
    add: (
      definitionId: string,
      inputs?: Readonly<Record<string, unknown>>,
      placement?: import('@/engine/pane/types.js').IndicatorPlacement,
    ) => chart.indicators.add(definitionId, inputs, placement),
    update: (
      instanceId: string,
      patch: {
        indicatorId?: string
        params?: Readonly<Record<string, unknown>>
        hidden?: boolean
      },
    ) => chart.indicators.update(instanceId, patch),
    move: (instanceId: string, target: { kind: 'pane'; paneId: string; index?: number }) =>
      chart.indicators.move(instanceId, target),
    remove: (instanceId: string) => chart.indicators.remove(instanceId),
    instances: chart.indicators.instances,
    readSeries: async (
      request: {
        readonly definitionId: string
        readonly inputs?: Readonly<Record<string, unknown>>
      },
      signal: AbortSignal,
    ) => {
      const res = await chart.indicators.readSeries(request, signal)
      const cutoff = chart.replayCutoff.peek()
      if (cutoff === null) return res
      const timestamps = res.timestamps.filter((ts) => ts <= cutoff)
      const timeline = createIndicatorTimelineProjection(res.timestamps, timestamps, false)
      const series = isIndicatorSeries(res.series)
        ? {
            ...projectIndicatorSeries(res.series, timeline),
            ...(res.series.hlines === undefined ? {} : { hlines: res.series.hlines }),
          }
        : res.series
      return { ...res, timestamps, series }
    },
  }
  const agentTools = createChartAgentToolDeps({
    indicators: createChartAgentIndicatorCommands({
      facade: replayGuardedIndicatorFacade,
      panes: chart.panes,
      loadIndicators: (indicatorIds) => runtime.definitions.load(indicatorIds),
      resolveCanonicalId: (indicatorId) => {
        const definition = runtime.definitions.getDefinition(indicatorId)
        return definition ? runtime.definitions.resolveCanonicalId(definition) : null
      },
      isRendererAvailable: (indicatorId) => runtime.definitions.isLoaded(indicatorId),
      readInputDefs: (indicatorId) =>
        indicatorCatalog.peek().find((definition) => definition.id === indicatorId)?.inputs,
      scope: () => ({
        period: chart.selection.period.peek(),
        timezone: chartTimezone(),
      }),
    }),
    drawings: createChartAgentDrawingCommands({
      drawingDocument: chart.drawingDocument,
      drawingCommands: chart.drawingCommands,
      scope: drawingScope,
      bars: () => chart.getData(),
    }),
    comparisons: createChartAgentComparisonCommands(chart.comparisonCommands),
    market: createChartAgentMarketQueries({
      listSources: (capability) =>
        listAgentMarketSources(
          marketRegistry,
          (source) => marketContext.health.state.peek()[source]?.capabilities,
          capability,
        ),
      lookup: (input) =>
        lookupInstrumentsBySymbol(marketRegistry, {
          symbol: input.query,
          ...(input.sources === undefined ? {} : { sources: input.sources }),
          ...(input.signal === undefined ? {} : { signal: input.signal }),
        }),
      search: (input) =>
        searchInstruments(marketRegistry, {
          keyword: input.query,
          limit: input.limit,
          ...(input.sources === undefined ? {} : { sources: input.sources }),
          ...(input.signal === undefined ? {} : { signal: input.signal }),
        }),
      market: replayGuardedMarket,
      now: () => chart.replayCutoff.peek() ?? Date.now(),
      formatter: marketFormatter,
    }),
    // 参考正文随脚本包发布，由宿主注入；未注入时工具仍在清单里，调用会明确失败。
    scripts: opts.scripts ?? createUnwiredScripts(),
  })

  const agent = createChartAgentController({
    activeBuffer: chart.activeBuffer,
    currentSpec: chart.selection.spec,
    selectedRange: chart.selectedRange,
    drawings: chart.drawing.drawings,
    selectedDrawingIds: chart.drawing.selectedIds,
    replayCutoff: chart.replayCutoff,
    readPaneRow,
    formatAnchorTime,
    tools: agentTools,
    marketDataTextFormatter: marketFormatter,
  })

  let disposal: Promise<void> | undefined

  function dispose(): Promise<void> {
    if (disposal) return disposal
    disposed = true
    for (const unsubscribe of layoutSubscriptions) unsubscribe()
    disposal = (async () => {
      const failures: unknown[] = []
      for (const release of [
        mounted.cleanup,
        () => templateManager.dispose(),
        () => layoutManager.dispose(),
        () => chart.destroy(),
      ]) {
        try {
          await release()
        } catch (error) {
          failures.push(error)
        }
      }
      if (failures.length) throw new AggregateError(failures, 'Chart controller disposal failed')
    })()
    return disposal
  }

  return {
    layouts: layoutManager.layouts,
    activeLayoutId: layoutManager.activeLayoutId,
    layoutAutoSave: layoutManager.layoutAutoSave,
    layoutDirty: layoutManager.layoutDirty,
    layoutSaveError: layoutManager.layoutSaveError,
    createLayout: (input) => layoutManager.createLayout(input),
    setLayoutAutoSave: (input) => layoutManager.setLayoutAutoSave(input),
    exportLayout: () => layoutManager.exportLayout(),
    applyLayout: (document) => layoutManager.applyLayout(document),
    retryLayoutSymbol: () => chart.retryLayoutSymbol(),
    loadIndicators: (definitionIds) => runtime.definitions.load(definitionIds),
    listLayouts: () => layoutManager.listLayouts(),
    saveLayout: (input) => layoutManager.saveLayout(input),
    switchLayout: (input) => layoutManager.switchLayout(input),
    renameLayout: (input) => layoutManager.renameLayout(input),
    duplicateLayout: (input) => layoutManager.duplicateLayout(input),
    deleteLayout: (input) => layoutManager.deleteLayout(input),
    templates: templateManager.templates,
    recentTemplateIds: templateManager.recentTemplateIds,
    currentIndicators: templateManager.currentIndicators,
    listTemplates: () => templateManager.listTemplates(),
    saveTemplate: (input) => templateManager.saveTemplate(input),
    renameTemplate: (input) => templateManager.renameTemplate(input),
    deleteTemplate: (input) => templateManager.deleteTemplate(input),
    applyTemplate: (input) => templateManager.applyTemplate(input),
    agent,
    favoriteIndicatorIds: chart.layoutInputs.favoriteIndicatorIds,
    setIndicatorFavorite: (indicatorId, favorite) => {
      if (!isDisposed()) chart.setFavoriteIndicator(indicatorId, favorite)
    },
    viewport,
    rightAxisEffectiveWidth: chart.rightAxisEffectiveWidth,
    leftAxisEffectiveWidth: chart.leftAxisEffectiveWidth,
    data: chart.data,
    replayCutoff: chart.replayCutoff,
    withIndicatorData: (compute) => chart.withIndicatorData(compute),
    dataLoading: chart.loading,
    dataError: chart.dataError,
    marketDataCacheStats: chart.getMarketData().stats,
    symbols: chart.symbols,
    theme: themeSignal,
    settings: chart.layoutInputs.settings,
    paneScaleTypes: chart.uiState.paneScaleTypes,
    panePriceAxisRanges: chart.uiState.paneRanges,
    rendererRuntime: chart.uiState.rendererRuntime,
    chartMode: chart.uiState.chartMode,
    lastBarPeriod: chart.uiState.lastBarPeriod,
    footprintSupported: chart.uiState.footprintSupported,
    indicators,
    subPanes,
    drawingTool: chart.drawing.tool,
    drawings: chart.drawing.drawings,
    canUndoDrawing: chart.drawingCommands.history.canUndo,
    canRedoDrawing: chart.drawingCommands.history.canRedo,
    selectedDrawingIds,
    globalDrawingLock,
    paneRatios,
    paneLayout,
    paneGeometry: chart.uiState.paneGeometry,
    interactionState,
    selectedRange: chart.selectedRange,
    rangeSelection: chart.rangeSelection,
    frameGeometry: chart.frameGeometry,
    legend: chart.legend,
    objects: chart.objects,
    axes: chart.axes,
    comparisonColors: chart.comparisonColors,
    comparisonLoading: chart.comparisonLoading,
    comparisonSpecs: chart.comparisonSpecs,
    symbolCatalog,
    catalog: indicatorCatalog,
    activeRangePreset: chart.activeRangePreset,
    ...dataMethods.methods,
    ...chartMethods,
    ...drawingMethods,
    dispose,
  }
}
