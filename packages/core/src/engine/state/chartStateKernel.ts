/** Chart 业务状态的 composition root：组合全部子状态并暴露派生信号。 */

import type { SymbolSpec } from '@/data/symbolSpec.js'
import { layoutSymbolFromSpec } from '@/engine/layout/impl/layoutSymbol.js'
import type { SymbolInfo } from '../../controllers/types.js'
import {
  type ChartSettings,
  normalizeSettings,
  resolveKLineGapRatio,
} from '../../foundation/config/chartSettings.js'
import type { MarketSessionRegistry } from '../../foundation/config/marketSession/marketSessionRegistry.js'
import { resolveSymbolMarketSession } from '../../foundation/config/marketSession/resolveSymbolMarketSession.js'
import { makePluginLayerId } from '../../foundation/plugin/impl/rendererLayerId.js'
import { batch, computed, type ReadonlySignal } from '../../foundation/reactivity/signal.js'
import { ChartWorkspaceId } from '../../foundation/types/chartView.js'
import { resolveMarketSessionSlots } from '../../foundation/utils/sessionTimeLabels.js'
import type { RendererBackendRuntime } from '../../rendering/render/rendererHost.js'
import {
  CHART_VIEW_DEFINITIONS,
  type ChartDataView,
  ChartDataViewId,
  type ChartModelModule,
  type ComparisonStateModule,
  createChartModel,
  createComparisonState,
  isTimeShareDataView,
  resolveChartWorkspaceId,
} from '../chartModel/index.js'
import { symbolInstrumentIdentityKey, symbolSpecIdentityKey } from '../data/symbolIdentity.js'
import {
  DEFAULT_DRAWING_TOOLBAR,
  type DrawingToolId,
  normalizeImportedDrawing,
} from '../drawing/index.js'
import { belongsToDrawingSymbol, bindDrawingSymbol } from '../drawing/model/impl/drawingScope.js'
import { createIndicatorLayerId } from '../indicators/indicatorLayerNaming.js'
import type { IndicatorMetadata } from '../indicators/indicatorMetadata.js'
import type { DefinitionRegistry } from '../indicators/registry/index.js'
import type { TemplateWorkspace, TemplateWorkspaces } from '../indicatorTemplate/index.js'
import { createDefaultLayoutWorkspace } from '../layout/impl/layoutDefaults.js'
import { selectLayoutSettings } from '../layout/impl/layoutSettings.js'
import {
  CHART_DOCUMENT_VERSION,
  type LayoutDocument,
  type LayoutWorkspaces,
} from '../layout/index.js'
import { priceAxisId } from '../pane/axisGroups.js'
import type { AxisScaleConfig } from '../pane/axisTypes.js'
import { PaneManager } from '../pane/index.js'
import type { PaneSpec } from '../pane/types.js'
import {
  COMPARISON_LINE_LAYER_ID,
  COMPARISON_LINE_RENDERER_NAME,
  MARKET_PROFILE_OVERLAY_LAYER_ID,
  MARKET_PROFILE_OVERLAY_RENDERER_NAME,
} from '../renderers/rendererIds.js'
import { SCALE_X_STRATEGIES } from '../scale/index.js'
import {
  createSeriesViewportMemory,
  type SeriesViewportMemory,
} from '../viewport/viewMemory/index.js'
import { type AxisStateModule, createAxisState } from './axisState.js'
import { createDataManagerState, type DataManagerStateModule } from './dataManagerState.js'
import { createDataState, type DataStateModule } from './dataState.js'
import { createDrawingState, type DrawingStateModule } from './drawingState.js'
import { createFootprintState } from './footprintState.js'
import { INDICATOR_ROLE } from './indicatorRole.js'
import {
  createIndicatorState,
  type IndicatorInstanceSpec,
  type IndicatorStateModule,
} from './indicatorState.js'
import type { DragMode } from './interactionState.js'
import {
  createInteractionState,
  type InteractionDeps,
  type InteractionStateModule,
} from './interactionState.js'
import { createOptionsState, type OptionsStateModule } from './optionsState.js'
import { createPaneState, type PaneStateModule } from './paneState.js'
import { createRendererState, type RendererStateModule } from './rendererState.js'
import { createSettingsState, type SettingsStateModule } from './settingsState.js'
import { StateKernel, type SubStateModule } from './stateKernel.js'
import { createSystemObjectState, type SystemObjectStateModule } from './systemObjectState.js'
import { createSystemThemeState, type SystemThemeStateModule } from './themeState.js'
import { createViewportState, type ViewportStateModule } from './viewportState.js'

/** Chart 投影到 Scene 的受管 renderer layer 描述。 */
export interface ActiveRendererDescriptor {
  readonly name: string
  readonly layerId: string
}

/** 判断指标是否可在当前数据视图参与渲染；旧指标默认仅支持 K 线。 */
function supportsIndicatorDataView(
  definition: IndicatorMetadata,
  dataView: ChartDataView,
): boolean {
  if (!definition.dataViews) return dataView === ChartDataViewId.KLine
  return (
    definition.dataViews.includes(dataView) ||
    (isTimeShareDataView(dataView) && definition.dataViews.includes(ChartDataViewId.TimeShare))
  )
}

/** 在支持当前数据视图时解析指标的 renderer plugin 名称。 */
function tryResolveIndicatorMetadata(
  definition: IndicatorMetadata | undefined,
  dataView: ChartDataView,
  paneId: string,
  indicatorId: string,
): IndicatorMetadata | null {
  if (!definition || !supportsIndicatorDataView(definition, dataView)) return null
  return definition
}

type RendererAdder = (
  target: ActiveRendererDescriptor[],
  name: string | null,
  layerId?: string,
) => void

/** 把单个指标实例投影到主图或副图的 renderer 列表。 */
function appendInstanceRenderers(
  instance: IndicatorInstanceSpec,
  dataView: ChartDataView,
  target: ActiveRendererDescriptor[],
  add: RendererAdder,
  definitions: DefinitionRegistry,
): void {
  const definition = definitions.getDefinition(instance.indicatorId)
  const resolved = tryResolveIndicatorMetadata(
    definition,
    dataView,
    instance.paneId,
    instance.indicatorId,
  )
  if (!resolved) return
  const options = {
    paneId: instance.paneId,
    indicatorId: instance.indicatorId,
    instanceId: instance.instanceId,
  }
  const layerId = createIndicatorLayerId(
    resolved.getRendererName,
    instance.indicatorId,
    instance.paneId,
    instance.instanceId,
  )
  add(target, resolved.getRendererName(options), layerId)
}

/** 从已启用指标状态解析当前数据视图实际需要的 renderer layer。 */
function resolveIndicatorRenderers(
  dataView: ChartDataView,
  instances: ReadonlyArray<IndicatorInstanceSpec>,
  definitions: DefinitionRegistry,
): ReadonlyArray<ActiveRendererDescriptor> {
  const renderers: ActiveRendererDescriptor[] = []
  const seen = new Set<string>()
  const add = (target: ActiveRendererDescriptor[], name: string | null, layerId?: string): void => {
    if (!name) return
    const id = layerId ?? makePluginLayerId(name)
    if (seen.has(id)) return
    seen.add(id)
    target.push({ name, layerId: id })
  }

  // 主副图指标从统一实例集合读取，图例由帧投影统一管理。
  for (const instance of instances) {
    // 隐藏实例仍保留渲染对象（对象树据此重新打开），但不进入活跃层集合，可见性以实例状态为准。
    if (instance.hidden === true) continue
    appendInstanceRenderers(instance, dataView, renderers, add, definitions)
  }
  return renderers
}
export interface ChartStateKernelDeps {
  initialOptions: {
    minKWidth: number
    maxKWidth: number
    zoomLevelCount: number
    bottomAxisHeight: number
    rightAxisWidth: number
    leftAxisWidth: number
    yPaddingPx: number
    priceLabelWidth?: number
    paneGap?: number
    defaultPaneMinHeightPx?: number
    panes: PaneSpec[]
    zoomLevels?: number
    initialZoomLevel?: number
    [key: string]: unknown
  }
  initialZoomLevel: number
  initialSettings?: Partial<ChartSettings>
  initialRendererRuntime?: RendererBackendRuntime
  /** 各市场分时交易时段注册表（分时几何 / 槽位共用）；未注入时分时槽位退化为 0 */
  marketSessions?: MarketSessionRegistry
  /** 指标与警报定义注册表；实例投影与面板命令共用。 */
  definitions: DefinitionRegistry
  scheduleDraw: (level?: unknown) => void
}

export class ChartStateKernel extends StateKernel {
  readonly footprint: import('./footprintState.js').FootprintStateModule
  readonly options: OptionsStateModule
  /** 缩放范围策略；导航持有实际缩放级别。 */
  readonly zoomConfig$: ReadonlySignal<{
    minKWidth: number
    maxKWidth: number
    zoomLevelCount: number
  }>
  readonly data: DataStateModule
  readonly viewport: ViewportStateModule
  readonly pane: PaneStateModule
  /** Pane 领域唯一写入口；布局和副图内容在此原子同步。 */
  readonly paneManager: PaneManager
  /** 系统主题注入（非用户偏好）；用户偏好在 settings.theme */
  readonly systemTheme: SystemThemeStateModule
  readonly settings: SettingsStateModule
  readonly axesState: AxisStateModule
  readonly mode: ChartModelModule
  readonly drawing: DrawingStateModule
  /** 系统对象（K 线等）的显隐与顺序；随布局文档存档。 */
  readonly systemObjects: SystemObjectStateModule
  readonly interaction: InteractionStateModule
  readonly dataManager: DataManagerStateModule
  /** 按序列记住的视口快照；由布局文档导入导出，图表是唯一写入者。 */
  readonly viewMemory: SeriesViewportMemory = createSeriesViewportMemory()
  readonly comparison: ComparisonStateModule
  readonly indicator: IndicatorStateModule
  readonly renderer: RendererStateModule

  readonly zoomLevel$: ReadonlySignal<number | null>
  readonly dataLength$: ReadonlySignal<number>
  /** 生效主题 light|dark（settings.theme + systemTheme 推导） */
  readonly effectiveTheme$: ReadonlySignal<'light' | 'dark'>
  /** 当前图表状态要求启用的受管 renderer layer。 */
  readonly activeRenderers$: ReadonlySignal<ReadonlyArray<ActiveRendererDescriptor>>
  /** 视口几何输入：轴高与密度系数；K 线宽度由导航的缩放级派生。 */
  readonly viewportGeometry$: ReadonlySignal<{
    bottomAxisHeight: number
    gapRatio: number
  }>
  /** 分时交易时段槽位数（由当前品种 market 派生，供可见区间与布局共用） */
  readonly sessionSlots$: ReadonlySignal<number>

  readonly signals: Record<string, ReadonlySignal<unknown>>
  readonly actions: Record<string, (...args: any[]) => void>

  private readonly definitions: DefinitionRegistry

  constructor(deps: ChartStateKernelDeps) {
    super()
    this.definitions = deps.definitions

    // ── Options state (before zoom, since zoom reads from options) ──
    this.options = createOptionsState(deps.initialOptions)

    // ── Data view state（缩放宽度需按视图派生）──
    this.settings = createSettingsState(deps.initialSettings)
    this.mode = createChartModel(this.settings.readonly.settings)

    // ── Zoom state ──
    this.zoomConfig$ = computed(() => ({
      minKWidth: this.options.readonly.options().minKWidth,
      maxKWidth: this.options.readonly.options().maxKWidth,
      zoomLevelCount: Math.max(2, Math.round(this.options.readonly.options().zoomLevelCount)),
    }))
    this.viewportGeometry$ = computed(() => ({
      bottomAxisHeight: this.options.readonly.options().bottomAxisHeight,
      gapRatio: resolveKLineGapRatio(this.settings.readonly.settings().klineDensity),
    }))

    // ── Data state ──
    this.data = createDataState()

    // ── Comparison state（对比品种独立 SSOT，不派生自 kline 主品种）──
    this.comparison = createComparisonState()

    // 比较叠加不替换主序列，视口与指标始终消费主品种数据长度。
    this.dataLength$ = this.data.readonly.dataLength

    // ── Data manager state (coordination layer) ──
    this.dataManager = createDataManagerState(
      computed(() => this.data.readonly.symbols()[0] ?? null),
    )
    // computed() 立即求值一次，故须在 dataManager 创建之后定义
    const marketSession$ = computed(() => {
      if (!SCALE_X_STRATEGIES[this.mode.readonly.dataView()].requiresMarketSession) return null
      const spec = this.dataManager.readonly.currentSpec()
      if (!deps.marketSessions || !spec) return null
      return resolveSymbolMarketSession(spec.instrument, deps.marketSessions)
    })
    this.sessionSlots$ = computed(() => {
      const session = marketSession$()
      return session ? resolveMarketSessionSlots(session) : 0
    })

    // ── Indicator state ──
    this.indicator = createIndicatorState(this.definitions)

    // ── Viewport state (now owned by kernel) ──
    this.viewport = createViewportState({
      geometry$: this.viewportGeometry$,
      dataLength$: this.dataLength$,
      dataView$: this.mode.readonly.dataView,
      data$: this.data.readonly.data,
      marketSession$,
      timeShareRange$: this.data.readonly.timeShareRange,
      zoom$: this.zoomConfig$,
      initialZoomLevel: deps.initialZoomLevel,
    })
    this.zoomLevel$ = computed(() => this.viewport.readonly.zoomLevel())

    // ── Pane state（从 initialOptions.panes 初始化，避免 layout 与 kernel 初始不一致）──
    this.pane = createPaneState(deps.initialOptions.bottomAxisHeight)
    {
      // 主图 role 是 PaneManager 分配新副图默认份额的依据，必须在进入 kernel 时补齐，
      // 不能只依赖调用方传入；与 restoreWorkspaces 的 role 归一化保持一致。
      const initialPanes = deps.initialOptions.panes ?? []
      this.pane.actions.commitLayout(initialPanes)
    }
    this.paneManager = new PaneManager({
      pane: this.pane,
      indicator: this.indicator,
      getDefinition: (definitionId) => this.definitions.getDefinition(definitionId),
      // 空副图回收前检查指标以外的内容；系统对象与当前标的的绘图都算占用。
      hasPaneContent: (paneId) => this.hasPaneContent(paneId),
    })

    // ── Settings state（用户偏好 SSOT，含 theme light|dark|auto）──
    // K 线形态由 settings.klineShape 直接派生，不再镜像进 mode 主序列偏好。
    this.footprint = createFootprintState({
      data: this.data,
      settings$: this.settings.readonly.settings,
      dataView$: this.mode.readonly.dataView,
      visibleRange$: this.viewport.readonly.visibleRange,
    })
    this.axesState = createAxisState(this.pane.readonly.activeWorkspace)
    this.renderer = createRendererState(
      deps.initialRendererRuntime ?? { effective: 'webgl', status: 'ready', error: null },
    )

    // ── 系统主题（auto 时参与 effectiveTheme 推导）──
    this.systemTheme = createSystemThemeState()
    this.effectiveTheme$ = computed(() => {
      const pref = this.settings.readonly.settings().theme
      if (pref === 'auto') return this.systemTheme.readonly.systemTheme()
      return pref === 'dark' ? 'dark' : 'light'
    })

    // ── 数据视图投影（数据视图、主序列渲染偏好与交互能力派生）──
    // 主图和指标统一从 kernel 状态投影；此处只输出意图，不执行 Layer 副作用。
    this.activeRenderers$ = computed(() => {
      const dataView = this.mode.readonly.dataView()
      const renderers = [
        ...CHART_VIEW_DEFINITIONS[dataView].systemLayers.map((name) => ({
          name,
          layerId: makePluginLayerId(name),
        })),
        ...resolveIndicatorRenderers(
          dataView,
          this.indicator.readonly.instances(),
          this.definitions,
        ),
      ]
      // 原生比较 Layer 由功能集合派生，不注册成图表模式或指标实例。
      if (dataView === ChartDataViewId.KLine && this.comparison.readonly.active()) {
        renderers.push({
          name: COMPARISON_LINE_RENDERER_NAME,
          layerId: COMPARISON_LINE_LAYER_ID,
        })
      }
      if (this.footprint.readonly.enabled()) {
        renderers.push({ name: 'footprint', layerId: makePluginLayerId('footprint') })
      }
      if (dataView === ChartDataViewId.KLine) {
        const profileMode = this.settings.readonly.settings().volumeProfileMode
        if (profileMode !== undefined && profileMode !== 'off') {
          renderers.push({
            name: MARKET_PROFILE_OVERLAY_RENDERER_NAME,
            layerId: MARKET_PROFILE_OVERLAY_LAYER_ID,
          })
        }
      }
      return Object.freeze([
        ...new Map(
          renderers.map((descriptor) => [descriptor.layerId, Object.freeze(descriptor)]),
        ).values(),
      ])
    })
    // ── Drawing state ──
    this.drawing = createDrawingState()
    // ── 系统渲染对象状态 ──
    this.systemObjects = createSystemObjectState()

    // ── Interaction state (reads viewport signals directly) ──
    this.interaction = createInteractionState({
      visibleRange$: this.viewport.readonly.visibleRange,
      scroll$: this.viewport.readonly.scroll,
      dpr$: this.viewport.readonly.dpr,
      scheduleDraw: deps.scheduleDraw,
    })

    // ── Flat signals bag for framework adapters ──
    this.signals = {
      // Zoom
      zoomLevel: this.viewport.readonly.zoomLevel,
      kWidth: computed(() => this.viewport.readonly.viewSnapshot()?.kWidth ?? null),
      kGap: this.viewport.readonly.kGap,
      // Data
      data: this.data.readonly.data,
      dataLength: this.data.readonly.dataLength,
      loading: this.data.readonly.loading,
      symbols: this.data.readonly.symbols,
      symbolCatalog: this.data.readonly.symbolCatalog,
      // Viewport
      dpr: this.viewport.readonly.dpr,
      viewport: this.viewport.readonly.viewport,
      viewportState: this.viewport.readonly.viewportState,
      visibleRange: this.viewport.readonly.visibleRange,
      scroll: this.viewport.readonly.scroll,
      // Pane
      paneRatios: this.pane.readonly.paneRatios,
      paneSpecs: this.pane.readonly.paneSpecs,
      // Theme（生效主题；偏好在 settings.theme）
      theme: this.effectiveTheme$,
      // Settings
      settings: this.settings.readonly.settings,
      rendererRuntime: this.renderer.readonly.runtime,
      // Mode
      chartMode: this.mode.readonly.chartMode,
      dataView: this.mode.readonly.dataView,
      lastBarPeriod: this.mode.readonly.lastBarPeriod,
      primaryRendererByView: this.mode.readonly.primaryRendererByView,
      effectivePrimaryRenderer: this.mode.readonly.effectivePrimaryRenderer,
      interactionCapabilities: this.mode.readonly.interactionCapabilities,
      activeRenderers: this.activeRenderers$,
      // Axis configs
      axisConfigs: this.axesState.readonly.configs,
      axisWorkspaces: this.axesState.readonly.workspaces,
      // Drawing
      drawingTool: this.drawing.readonly.drawingTool,
      drawingToolbar: this.drawing.readonly.toolbar,
      magnetMode: this.drawing.readonly.magnetMode,
      continuousDrawing: this.drawing.readonly.continuousDrawing,
      drawings: this.drawing.readonly.drawings,
      selectedDrawingIds: this.drawing.readonly.selectedDrawingIds,
      // Interaction
      interactionSnapshot: this.interaction.readonly.interactionSnapshot,
      crosshairIndex: this.interaction.readonly.crosshairIndex,
      // Comparison
      comparisonColors: this.comparison.readonly.colors,
      comparisonLoading: this.comparison.readonly.loading,
      comparisonSpecs: this.comparison.readonly.specs,
      comparisonActive: this.comparison.readonly.active,
      // Indicator
      subPanes: this.indicator.readonly.subPanes,
    }

    // ── Flat actions bag for framework adapters ──
    this.actions = {
      setZoomLevel: (level: number) => this.viewport.commands.setZoomLevel(level),
      setSymbols: (symbols: ReadonlyArray<SymbolSpec>) => {
        const snapshot = symbols.map((symbol) => ({ ...symbol }))
        const previous = this.data.readonly.symbols.peek()[0]
        const next = snapshot[0]
        const previousIdentity = previous ? symbolSpecIdentityKey(previous) : null
        const nextIdentity = next ? symbolSpecIdentityKey(next) : null
        batch(() => {
          // 手动价格范围属于本次品种展示，不缓存，也不随品种或数据源继承。
          if (previousIdentity !== nextIdentity) this.axesState.actions.resetAllRanges()
          this.data.actions.setSymbols(snapshot)
        })
      },
      setComparisonSpecs: (specs: ReadonlyArray<SymbolSpec>) => {
        batch(() => {
          let previousScale = this.comparison.readonly.previousScale.peek()
          const active = this.comparison.readonly.active.peek()
          const entering = !active && specs.length > 0
          const leaving = active && specs.length === 0
          if (entering || (leaving && previousScale !== null)) {
            const workspaceId = ChartWorkspaceId.KLine
            const axisId = priceAxisId(this.systemObjects.readonly.pricePaneId.peek())
            const config = this.axesState.actions.createAxis(axisId, workspaceId)
            if (entering) {
              previousScale = config.scale
              this.axesState.actions.setScale(
                axisId,
                { type: 'percent', base: { mode: 'auto' } },
                workspaceId,
              )
            } else if (previousScale !== null) {
              this.axesState.actions.setScale(axisId, previousScale, workspaceId)
              previousScale = null
            }
          }
          this.writeComparisonSpecs(specs, previousScale)
        })
      },
      setSymbolCatalog: (catalog: ReadonlyArray<SymbolInfo>) =>
        this.data.actions.setSymbolCatalog(catalog),
      resetData: () => this.data.actions.reset(),
      setPaneRatios: (ratios: Record<string, number>) => this.pane.actions.setPaneRatios(ratios),
      commitPaneLayout: (specs: PaneSpec[]) => this.pane.actions.commitLayout(specs),
      setTheme: (theme: 'light' | 'dark') => this.settings.actions.patch({ theme }),
      setSystemTheme: (theme: 'light' | 'dark') => this.systemTheme.actions.setSystemTheme(theme),
      setRendererRuntime: (runtime: RendererBackendRuntime) =>
        this.renderer.actions.setRuntime(runtime),
      setDataView: (view: ChartDataView, lastBarPeriod?: string) => {
        const workspaceId = resolveChartWorkspaceId(view)
        batch(() => {
          this.mode.actions.setDataView(view, lastBarPeriod)
          this.indicator.actions.setActiveWorkspace(workspaceId)
          // 全局对象不随工作区切换身份，所属容器必须一起进入目标工作区。
          this.pane.actions.setActiveWorkspace(
            workspaceId,
            new Set([this.systemObjects.readonly.pricePaneId.peek()]),
          )
        })
      },
      setLastBarPeriod: (period: string) => this.mode.actions.setLastBarPeriod(period),
      setDrawingTool: (tool: DrawingToolId) => this.drawing.actions.setDrawingTool(tool),
      updateCrosshair: (
        pos: { x: number; y: number } | null,
        price: number | null,
        index?: number | null,
      ) => this.interaction.actions.updateCrosshair(pos, price, index),
      setCrosshairIndex: (index: number | null) =>
        this.interaction.actions.setCrosshairIndex(index),
      updateHover: (index: number | null, paneId: string | null) =>
        this.interaction.actions.updateHover(index, paneId),
      setHoveredIndex: (index: number | null) => this.interaction.actions.setHoveredIndex(index),
      setActivePaneId: (paneId: string | null) => this.interaction.actions.setActivePaneId(paneId),
      startDrag: (mode: DragMode) => this.interaction.actions.beginDrag(mode),
      endDrag: () => this.interaction.actions.endDrag(),
      setDragMode: (mode: DragMode) => this.interaction.actions.transitionDragMode(mode),
      setSeparatorHover: (paneId: string | null) =>
        this.interaction.actions.setSeparatorHover(paneId),
      setAxisHover: (axisId: string | null) => this.interaction.actions.setAxisHover(axisId),
      updateTooltip: (pos: { x: number; y: number }) => this.interaction.actions.updateTooltip(pos),
      resetInteraction: () => this.interaction.actions.reset(),
      setComparisonColors: (colors: ReadonlyMap<string, string>) =>
        this.comparison.actions.setColors(colors),
      setComparisonLoading: (loading: boolean) => this.comparison.actions.setLoading(loading),
    }
    this.actions.setDataView(ChartDataViewId.KLine)
  }

  private writeComparisonSpecs(
    specs: ReadonlyArray<SymbolSpec>,
    previousScale: AxisScaleConfig | null,
  ): void {
    this.comparison.actions.setSpecs(specs, previousScale)
    this.comparison.actions.syncColors(specs)
  }

  /**
   * Pane 是否还承载指标以外的内容（系统对象、当前标的的绘图）。
   *
   * 指标实例由 PaneManager 按实例列表判断，这里不重复读取；
   * 空副图回收与系统对象移出后的回收都走这一处，避免两份判定漂移。
   *
   * @param paneId 目标 Pane
   * @returns 仍有指标以外的内容时为 true
   */
  hasPaneContent(paneId: string): boolean {
    if (this.systemObjects.readonly.pricePaneId.peek() === paneId) return true
    const spec = this.dataManager.readonly.currentSpec.peek()
    const symbolKey = spec ? symbolSpecIdentityKey(spec) : undefined
    return this.drawing.readonly.drawings
      .peek()
      .some(
        (drawing) =>
          drawing.ownerId === undefined &&
          drawing.paneId === paneId &&
          belongsToDrawingSymbol(drawing, symbolKey),
      )
  }

  /** 返回两个视图工作区的用户配置快照，排除由 mode 管理的系统实例。 */
  snapshotViewWorkspaces(): LayoutWorkspaces {
    const indicatorWorkspaces = this.indicator.readonly.configurations.peek()
    const paneWorkspaces = this.pane.readonly.workspaces.peek()
    const axisWorkspaces = this.axesState.readonly.workspaces.peek()
    const snapshot = (workspaceId: ChartWorkspaceId) => {
      const pane = paneWorkspaces[workspaceId]
      return {
        instances: indicatorWorkspaces[workspaceId].map((instance) => ({
          ...instance,
          params: { ...instance.params },
        })),
        paneSpecs: pane.paneSpecs.map(({ id, ratio, visible, minHeightPx }) => ({
          id,
          ratio,
          visible,
          minHeightPx,
        })),
        // 轴配置是完整快照，不做默认值裁剪；文档与运行时是同一份事实。
        axes: axisWorkspaces[workspaceId],
      }
    }
    return {
      [ChartWorkspaceId.KLine]: snapshot(ChartWorkspaceId.KLine),
      [ChartWorkspaceId.TimeShare]: snapshot(ChartWorkspaceId.TimeShare),
    }
  }

  /** 聚合图表配置、已确认绘图与可恢复视口位置，生成独立的持久化快照。 */
  exportLayout(): LayoutDocument {
    const spec = this.dataManager.readonly.currentSpec.peek()
    const previousScale = this.comparison.readonly.previousScale.peek()
    return structuredClone({
      version: CHART_DOCUMENT_VERSION,
      currentSymbol: spec ? layoutSymbolFromSpec(spec) : null,
      workspaces: this.snapshotViewWorkspaces(),
      ...(previousScale === null
        ? {}
        : { comparison: { specs: this.comparison.readonly.specs.peek(), previousScale } }),
      settings: selectLayoutSettings(this.settings.readonly.settings.peek()),
      drawings: this.drawing.readonly.drawings.peek(),
      systemObjects: this.systemObjects.readonly.state.peek(),
      favoriteIndicatorIds: this.indicator.readonly.favoriteIndicatorIds.peek(),
      viewport: this.viewMemory.exportMap(),
      interaction: this.drawing.readonly.toolbar.peek(),
    })
  }

  /** 新布局从默认图表设置和单主窗格开始，不复制用户指标。 */
  createLayout(): LayoutDocument {
    const spec = this.dataManager.readonly.currentSpec.peek()
    return {
      version: CHART_DOCUMENT_VERSION,
      currentSymbol: spec ? layoutSymbolFromSpec(spec) : null,
      workspaces: {
        kline: createDefaultLayoutWorkspace(ChartWorkspaceId.KLine),
        timeshare: createDefaultLayoutWorkspace(ChartWorkspaceId.TimeShare),
      },
      drawings: [],
      favoriteIndicatorIds: [],
      settings: selectLayoutSettings(normalizeSettings()),
      interaction: DEFAULT_DRAWING_TOOLBAR,
    }
  }

  /** 布局和用户指标在一次 batch 中恢复，再重建当前视图的系统实例。 */
  applyLayout(document: LayoutDocument, dataView = this.mode.readonly.dataView.peek()): void {
    const selection = document.currentSymbol
    const current = this.dataManager.readonly.currentSpec.peek()
    const drawingSymbol =
      selection?.source && selection.instrumentId
        ? symbolInstrumentIdentityKey(selection.source, selection.instrumentId)
        : selection === undefined && document.unreadableSymbol === undefined && current
          ? symbolSpecIdentityKey(current)
          : undefined
    batch(() => {
      this.indicator.actions.restoreWorkspaces(document.workspaces)
      this.indicator.actions.restoreFavorites(document.favoriteIndicatorIds ?? [])
      this.pane.actions.restoreWorkspaces(document.workspaces)
      this.settings.actions.replace(selectLayoutSettings(document.settings ?? {}))
      this.axesState.actions.restore({
        kline: document.workspaces.kline.axes,
        timeshare: document.workspaces.timeshare.axes,
      })
      this.drawing.actions.restoreToolbar(document.interaction)
      this.drawing.actions.commitDocument(
        (document.drawings ?? []).map((drawing) =>
          normalizeImportedDrawing(bindDrawingSymbol(drawing, drawingSymbol)),
        ),
        [],
      )
      this.systemObjects.actions.restore(document.systemObjects)
      this.writeComparisonSpecs(
        document.comparison?.specs ?? [],
        document.comparison?.previousScale ?? null,
      )
      this.actions.setDataView(dataView)
    })
  }

  /**
   * 应用指标模板：只替换用户指标与副图布局。
   *
   * @remarks
   * 模板是「用哪些指标」，不是整张图表的快照。因此商品、周期、图表设置、绘图、
   * 视口与价格轴都保持原样，只把指标实例与窗格规格换掉。
   * 系统实例由当前图表模式拥有，恢复时会自动保留，模板无法把它们带到别的图表。
   *
   * @param workspaces 模板的两个数据视图快照。
   */
  applyIndicatorTemplate(workspaces: TemplateWorkspaces): void {
    const axisWorkspaces = this.axesState.readonly.workspaces.peek()
    batch(() => {
      // 复用布局恢复路径：两者对指标与窗格的写入语义完全相同。
      // 轴覆盖不属于模板，沿用当前图表已有偏好。
      const asLayout = (
        workspace: TemplateWorkspace,
        workspaceId: ChartWorkspaceId,
      ): LayoutWorkspaces[ChartWorkspaceId] => ({
        ...workspace,
        axes: axisWorkspaces[workspaceId],
      })
      const restored: LayoutWorkspaces = {
        [ChartWorkspaceId.KLine]: asLayout(
          workspaces[ChartWorkspaceId.KLine],
          ChartWorkspaceId.KLine,
        ),
        [ChartWorkspaceId.TimeShare]: asLayout(
          workspaces[ChartWorkspaceId.TimeShare],
          ChartWorkspaceId.TimeShare,
        ),
      }
      this.indicator.actions.restoreWorkspaces(restored)
      this.pane.actions.restoreWorkspaces(restored)
      this.actions.setDataView(this.mode.readonly.dataView.peek())
    })
  }

  dispose(): void {
    this.footprint.dispose()
    this.options.dispose()
    this.data.dispose()
    this.viewport.dispose()
    this.pane.dispose()
    this.axesState.dispose()
    this.settings.dispose()
    this.systemTheme.dispose()
    this.mode.dispose()
    this.drawing.dispose()
    this.systemObjects.dispose()
    this.interaction.dispose()
    this.comparison.dispose()
    this.indicator.dispose()
    this.renderer.dispose()
  }
}
