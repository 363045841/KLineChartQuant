/**
 * @363045841yyt/klinechart — public API surface.
 *
 * 完整 Vue 工作台与组件的唯一产品入口，内部模块随构建产物交付。
 * Bridges core signals to Vue's
 * reactivity via `shallowRef` subscriptions so each adapter owns its own
 * reactivity boundary — no proxy wrapping of immutable signal values.
 */

import type {
  ChartController,
  ChartMountOptions,
  ChartViewport,
  IndicatorDefinition,
  IndicatorInstance,
  InteractionSnapshot,
  KLineData,
  ReadonlySignal,
} from '@363045841yyt/klinechart-core'
import {
  createChartController,
  createIndicatorSelectorController,
} from '@363045841yyt/klinechart-core'
import { KlineChart } from '@vue-src/components/index.js'
import {
  dismissNavigatorLayer,
  hasNavigatorLayer,
} from '@vue-src/components/common/navigation/impl/navigatorLayer.js'
import { useOrProvideNavigationService } from '@vue-src/features/navigation/index.js'
import { installScrollbarAutoHide } from '@vue-src/composables/ui/scrollbarAutoHide.js'
import { type ComputedRef, computed, onBeforeUnmount, onScopeDispose, type Ref, shallowRef, watch } from 'vue'
import KlineWorkbench from './workbench/KlineWorkbench.vue'
import './styles/theme-scheme.css'
import './styles/fonts.css'
import './styles/typography.css'
import './styles/scrollbar.css'
import './styles/motion.css'
import './styles/interaction.css'

installScrollbarAutoHide()

// 对象树与渲染对象是同一组的公开契约，从产品入口一并导出，避免消费方到处找。
export type {
  AxisBinding,
  ChartController,
  ChartMountOptions,
  ChartSyncFlags,
  ChartViewport,
  CrosshairTimestampBroadcast,
  KLineData,
  MarketProfileRow,
  MarketProfileSnapshot,
  MultiChartGridController,
  MultiChartGridPersistence,
  MultiChartGridSnapshot,
  MultiChartTopology,
  ObjectAxesApi,
  ObjectTree,
  PaneObjectGroup,
  PaneObjectRow,
  RenderObject,
  RenderObjectCapabilities,
  RenderObjectCommands,
  RenderObjectDescriptor,
  RenderObjectKind,
  RenderObjectMoveTarget,
  TopologyOption,
  VolumeProfileDisplayMode,
} from '@363045841yyt/klinechart-core'
export {
  computeMarketProfileSnapshot,
  createMultiChartGridController,
  findNearestVisibleFrameIndex,
  findNearestVisibleTimestampIndex,
  INSTANCE_MOVE_KIND,
  MULTI_CHART_TOPOLOGIES,
  SECONDARY_DEFAULT_PERIODS,
  topologyPaneCount,
} from '@363045841yyt/klinechart-core'

// ---------------------------------------------------------------------------
// SFC components (for consumers using Vite / SFC compiler)
// ---------------------------------------------------------------------------

export type {
  InstanceMoveTarget,
  LegendComparisonRow,
  LegendCurrentBar,
  LegendIndicatorRow,
  LegendLayout,
  LegendTemplateContext,
  LegendTimeshareRow,
} from '@363045841yyt/klinechart-core/controllers'
export type {
  BarsRequest,
  DataSourceInstrument,
  HistoryPage,
  HistoryRequest,
  InstrumentDescriptor,
  MarketDataSource,
  SourceCapabilities,
  StreamEvent,
  StreamFrame,
  StreamPhase,
  StreamRegistry,
  StreamSubscription,
} from '@363045841yyt/klinechart-core/market-data'
export {
  createMarketDataHost,
  InstrumentType,
  KLineAdjustment,
  KLinePeriod,
  MarketDataContext,
} from '@363045841yyt/klinechart-core/market-data'
export { default as ColorPicker } from '@vue-src/components/color/impl/ColorPicker.vue'
export type { ColorPickerProps } from '@vue-src/components/color/types.js'
export type {
  KlineTooltipSlotProps,
  LegendSlotProps,
} from '@vue-src/components/index.js'
export {
  DrawingStyleToolbar,
  IndicatorSelector,
  KLineTooltip,
  KlineChart,
  LeftToolbar,
  ParamsDialog,
  SecondaryChartPane,
} from '@vue-src/components/index.js'
export {
  SCRIPT_SOURCE_STORE_KEY,
  type ScriptSourceStore,
} from '@vue-src/composables/chart/scriptEditor/types.js'
export {
  MARKET_DATA_CONTEXT_KEY,
  provideMarketDataContext,
  useMarketDataContext,
} from '@vue-src/composables/market/useMarketDataContext.js'
export {
  createMultiChartGridState,
  MULTI_CHART_GRID_KEY,
  type MultiChartGridContext,
} from '@vue-src/features/multi-chart/multiChartGrid.js'

// ---------------------------------------------------------------------------
// Interaction primitives (overlay, toast + undo, textarea)
// ---------------------------------------------------------------------------

export { default as BaseModal } from '@vue-src/components/common/dialog/BaseModal.vue'
export { default as ToastViewport } from '@vue-src/components/common/feedback/ToastViewport.vue'
export { default as BaseTextarea } from '@vue-src/components/common/form/BaseTextarea.vue'
export { default as BasePopover } from '@vue-src/components/common/overlay/BasePopover.vue'
export { default as BaseTooltip } from '@vue-src/components/common/overlay/BaseTooltip.vue'
export {
  type AnchoredPlacement,
  type UseAnchoredPopoverOptions,
  useAnchoredPopover,
} from '@vue-src/composables/overlay/useAnchoredPopover.js'
export {
  type UseRovingFocusOptions,
  useRovingFocus,
} from '@vue-src/composables/overlay/useRovingFocus.js'
export {
  type CreateToastStoreOptions,
  createToastStore,
  provideToast,
  TOAST_STORE_KEY,
  type ToastAction,
  type ToastApi,
  type ToastDismissReason,
  type ToastHandle,
  type ToastItem,
  type ToastOptions,
  type ToastStore,
  type ToastTone,
  type UndoToastOptions,
  useToast,
} from '@vue-src/composables/toast/useToast.js'

// ---------------------------------------------------------------------------
// Shared Agent workbench (browser and Electron Renderer)
// ---------------------------------------------------------------------------

export { formatTimeInTimeZone } from '@363045841yyt/klinechart-core'
export type { ChartSettings } from '@363045841yyt/klinechart-core/config'
export type { MarketDataConfiguration } from '@363045841yyt/klinechart-core/market-data'
export {
  createBuiltinMarketDataContext,
  createMockDataSource,
} from '@363045841yyt/klinechart-core/market-data/sources'
export { createPersistedMarketDataHost } from '@vue-src/features/market/impl/persisted-market-data-host.js'
export type { PersistedMarketDataHost } from '@vue-src/features/market/types.js'
export { default as AlertNotificationStack } from './components/alert/AlertNotificationStack.vue'
export {
  type BrowserAppRuntimeOptions,
  provideBrowserAppRuntime,
} from './composables/runtime/useAppRuntime.js'
export {
  createSidePanelSideStorage,
  createSidePanelWidthStorage,
} from './features/side-panel/impl/side-panel-storage.js'
export { default as SidePanelShell } from './features/side-panel/SidePanelShell.vue'
export type {
  SidePanelDefinition,
  SidePanelSide,
  SidePanelSideStorage,
  SidePanelSlotProps,
  SidePanelWidthStorage,
} from './features/side-panel/types.js'
export type { KlineWorkbenchHandle, KlineWorkbenchProps } from './workbench/types.js'
export { KlineWorkbench }

// ---------------------------------------------------------------------------
// createChart — imperative mount
// ---------------------------------------------------------------------------

/**
 * Imperative mount API. Returns a controller; caller is responsible for `dispose`.
 *
 * Throws if container is null/undefined (SSR-safe guard).
 */
export function createChart(opts: ChartMountOptions): Promise<ChartController> {
  if (opts.container == null) {
    throw new Error(
      '[@363045841yyt/klinechart] createChart: `container` is required and must be a non-null HTMLElement',
    )
  }
  return createChartController(opts)
}

import { coreSignalToVueRef } from '@vue-src/utils/signalBridge.js'

export { coreSignalToVueRef }

// ---------------------------------------------------------------------------
// useChart �?composable
// ---------------------------------------------------------------------------

/**
 * Composable. Pass a template ref to the container element.
 *
 * Watches `containerRef` to populate; once it does, calls `createChart`
 * and exposes the controller via a `shallowRef`. Disposes on scope teardown.
 */
export function useChart(
  containerRef: Ref<HTMLElement | null>,
  opts: Omit<ChartMountOptions, 'container'>,
): { chart: Ref<ChartController | null> } {
  const chart = shallowRef<ChartController | null>(null)
  let disposed = false

  const mountIfReady = (el: HTMLElement | null): void => {
    if (el == null || chart.value != null) return
    void createChart({ ...opts, container: el })
      .then((ctrl) => {
        if (disposed) {
          ctrl.dispose()
          return
        }
        chart.value = ctrl
      })
      .catch((error: unknown) => {
        console.error('[createChart] mount failed', error)
      })
  }

  // Mount synchronously if the ref is already populated (e.g. SFC where the
  // template ref is set before this composable's effect runs).
  mountIfReady(containerRef.value)

  // Otherwise watch for the ref to populate.
  const stopWatch = watch(
    containerRef,
    (el) => {
      mountIfReady(el)
    },
    { immediate: true, flush: 'post' },
  )

  const dispose = (): void => {
    disposed = true
    stopWatch()
    const ctrl = chart.value
    if (ctrl != null) {
      ctrl.dispose()
      chart.value = null
    }
  }

  onScopeDispose(dispose)
  // Belt-and-braces: SFC components running outside a manual scope still get
  // unmount cleanup via the component lifecycle hook.
  onBeforeUnmount(dispose)

  return { chart }
}

// ---------------------------------------------------------------------------
// useIndicators �?composable
// ---------------------------------------------------------------------------

/**
 * Read the Chart's indicators signal through a read-only Vue view.
 */
export function useIndicators(controller: ChartController): {
  indicators: ComputedRef<ReadonlyArray<IndicatorInstance>>
  add: ChartController['addIndicator']
  move: ChartController['moveIndicator']
  remove: ChartController['removeIndicator']
  update: ChartController['updateIndicator']
} {
  const indicators = coreSignalToVueRef(controller.indicators)

  return {
    indicators,
    add: controller.addIndicator.bind(controller),
    move: controller.moveIndicator.bind(controller),
    remove: controller.removeIndicator.bind(controller),
    update: controller.updateIndicator.bind(controller),
  }
}

/**
 * Read the Chart's interactionState signal through a read-only Vue view.
 * 仅当 snapshot 引用变化时更新（kernel 侧已做字段级短路与引用缓存）。
 */
export function useInteractionState(controller: ChartController): ComputedRef<InteractionSnapshot> {
  return coreSignalToVueRef(controller.interactionState)
}

/**
 * Read the Chart's paneRatios signal through a read-only Vue view.
 */
export function usePaneRatios(
  controller: ChartController,
): ComputedRef<Readonly<Record<string, number>>> {
  return coreSignalToVueRef(controller.paneRatios)
}

/**
 * Read the Chart's viewport signal through a read-only Vue view.
 * 引用相等则跳过，配合 viewport 侧缓存减少滚动抖动更新。
 */
export function useViewport(controller: ChartController): ComputedRef<ChartViewport | null> {
  return coreSignalToVueRef(controller.viewport)
}

// ---------------------------------------------------------------------------
// useIndicatorSelector — composable
// ---------------------------------------------------------------------------

/**
 * Bridge the indicator selector signals into Vue refs.
 *
 * Creates an internal IndicatorSelectorController for menu/search/filter UI
 * state (catalog from `controller.catalog`), and delegates add/remove to the
 * ChartController engine methods.
 */
export function useIndicatorSelector(controller: ChartController): {
  catalog: ReadonlySignal<ReadonlyArray<IndicatorDefinition>>
  filteredMain: ComputedRef<ReadonlyArray<IndicatorDefinition>>
  filteredSub: ComputedRef<ReadonlyArray<IndicatorDefinition>>
  menuOpen: ComputedRef<boolean>
  searchQuery: ComputedRef<string>
  add: (definitionId: string) => Promise<string | null>
  remove: (instanceId: string) => boolean
  openMenu: () => void
  closeMenu: () => void
  toggleMenu: () => void
  setSearchQuery: (q: string) => void
  isActive: (definitionId: string) => boolean
} {
  const selector = createIndicatorSelectorController({
    catalog: controller.catalog,
  })
  const navigation = useOrProvideNavigationService()

  onScopeDispose(() => selector.dispose())

  const filteredMain = coreSignalToVueRef(selector.filteredMain)
  const filteredSub = coreSignalToVueRef(selector.filteredSub)
  const searchQuery = coreSignalToVueRef(selector.searchQuery)
  const menuOpen = computed(() => hasNavigatorLayer(navigation.layers.value, 'indicatorSelector'))

  /** 先按需加载指标实现，再添加到对应位置。 */
  async function add(definitionId: string): Promise<string | null> {
    const def = controller.catalog.peek().find((d) => d.id === definitionId)
    if (def === undefined) return null
    await controller.loadIndicators([definitionId])
    return controller.addIndicator(definitionId)
  }

  function remove(instanceId: string): boolean {
    return controller.removeIndicator(instanceId)
  }

  function isActive(definitionId: string): boolean {
    return controller.indicators.peek().some((i) => i.definitionId === definitionId)
  }

  return {
    catalog: controller.catalog,
    filteredMain,
    filteredSub,
    menuOpen,
    searchQuery,
    add,
    remove,
    openMenu: () => {
      if (!hasNavigatorLayer(navigation.layers.value, 'indicatorSelector')) {
        navigation.push({ kind: 'indicatorSelector' })
      }
    },
    closeMenu: () => dismissNavigatorLayer(navigation, 'indicatorSelector'),
    toggleMenu: () => {
      if (hasNavigatorLayer(navigation.layers.value, 'indicatorSelector')) {
        dismissNavigatorLayer(navigation, 'indicatorSelector')
      } else {
        navigation.push({ kind: 'indicatorSelector' })
      }
    },
    setSearchQuery: (q: string) => selector.setSearchQuery(q),
    isActive,
  }
}

// ---------------------------------------------------------------------------
// KlineWorkbench is the product entry; KMapPlugin is intentionally removed.
// ---------------------------------------------------------------------------

export { CORE_VERSION, VERSION } from '@vue-src/version.js'
export {
  resolveSymbolLogo,
  symbolMonogram,
} from './components/symbol/logo/impl/resolveSymbolLogo.js'
export {
  createSymbolLogoDirectory,
  SYMBOL_LOGO_DIRECTORY_KEY,
} from './components/symbol/logo/impl/symbolLogoDirectory.js'
export { default as SymbolAvatar } from './components/symbol/logo/SymbolAvatar.vue'
export type {
  SymbolAvatarSize,
  SymbolLogoDescriptor,
  SymbolLogoDirectory,
  SymbolLogoInput,
} from './components/symbol/logo/types.js'
export {
  getKlcIconComponent,
  getKlcIconSpec,
  KLC_ALL_ICON_SPECS,
  KLC_ICONS,
  KlcIcon,
  type KlcIconCategory,
  type KlcIconGrid,
  type KlcIconSpec,
  requireKlcIconComponent,
  requireKlcIconSpec,
} from './icons/index.js'
export { provideWorkspaceAppearance } from './workspace/impl/provideWorkspaceAppearance.js'
export { useWorkspaceTabs } from './workspace/impl/useWorkspaceTabs.js'
export {
  type TabDropTarget,
  type TabPlacement,
  tabLabelForSpec,
} from './workspace/impl/workspace-tabs.js'
export type { WorkspaceTab } from './workspace/types.js'
export { default as WorkspaceContent } from './workspace/WorkspaceContent.vue'
export { default as WorkspaceTabBar } from './workspace/WorkspaceTabBar.vue'
