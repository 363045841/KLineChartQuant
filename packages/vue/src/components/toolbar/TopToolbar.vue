<!-- 图表顶部控件及固定在右侧的图表操作入口。 -->
<template>
  <div class="top-toolbar">
    <div v-if="$slots.start" class="top-toolbar__host"><slot name="start" /></div>
    <div
      ref="toolbarRef"
      class="top-toolbar__controls"
      @mousedown="onMouseDown"
      @mousemove="onMouseMove"
      @mouseup="onMouseUp"
      @mouseleave="onMouseUp"
      @wheel="onWheel"
    >
      <SymbolSelector
        class="top-toolbar__item"
        v-if="displaySymbol"
        :symbol="displaySymbol"
        :selected-item="symbolItem"
        :symbols="symbolPool"
        :search="search"
        :loading="symbolLoading"
        :error="symbolError"
        :retrying="symbolRetrying"
        :error-message="symbolErrorMessage"
        :aggregation-sources="aggregationSources"
        :enabled-source-names="enabledSourceNames"
        :watchlist-keys="watchlistKeys"
        @change="onSymbolSelectorChange"
        @add-watchlist="emit('addWatchlist', $event)"
        @manage-sources="showSourceDialog = true"
      />
      <CompareSymbolSelector
        class="top-toolbar__item"
        :symbols="symbolPool"
        :search="search"
        :selected="overlaySymbols"
        :selected-items="overlaySymbolItems"
        :comparison-colors="comparisonColors"
        :comparison-loading="comparisonLoading"
        :aggregation-sources="aggregationSources"
        :enabled-source-names="enabledSourceNames"
        @add="emit('addOverlaySymbol', $event)"
        @remove="emit('removeOverlaySymbol', $event)"
        @manage-sources="showSourceDialog = true"
      />
      <KLineLevelDropdown
        class="top-toolbar__item"
        v-if="supportedKLineLevels === undefined || supportedKLineLevels.length > 0"
        :model-value="kLineLevel"
        :supported-levels="supportedKLineLevels"
        @update:model-value="emit('kLineLevelChange', $event)"
      />
      <KLineAdjustmentDropdown
        class="top-toolbar__item"
        v-if="supportedAdjustments === undefined || supportedAdjustments.length > 0"
        :model-value="kLineAdjust"
        :supported-adjustments="supportedAdjustments"
        @update:model-value="emit('kLineAdjustChange', $event)"
      />
      <KLineShapeDropdown
        v-if="!showBackButton"
        class="top-toolbar__item"
        :model-value="kLineShape"
        :disabled-values="kLineShapeDisabled"
        @update:model-value="emit('kLineShapeChange', $event)"
      />
      <IndicatorTemplateMenu
        v-if="!showBackButton"
        class="top-toolbar__item"
        :controller="layoutController ?? null"
        @toggle-indicator="emit('toggleIndicator')"
      />
      <BaseTooltip
        v-if="!showBackButton"
        content="K 线历史回放 (无未来函数)"
        placement="bottom"
      >
        <button
          type="button"
          class="control-button top-toolbar__item replay-trigger"
          :class="{ 'is-active': replayActive }"
          :aria-pressed="!!replayActive"
          aria-label="历史回放"
          @click="emit('toggleReplay')"
        >
          <IconTablerRewindBackward10 class="replay-trigger__icon" aria-hidden="true" />
          <span>回放</span>
        </button>
      </BaseTooltip>
      <BaseTooltip
        v-if="!showBackButton && kLineShape === FOOTPRINT_SHAPE"
        content="足迹图设置"
        placement="bottom"
      >
        <BaseIconButton
          label="足迹图设置"
          class="footprint-settings-button"
          @click="emit('footprintSettings')"
        >
          <IconTablerSettings class="footprint-settings-button__icon" aria-hidden="true" />
        </BaseIconButton>
      </BaseTooltip>
      <MarketDataManagementDialog
        :show="showSourceDialog"
        @close="showSourceDialog = false"
      >
        <template v-if="$slots['source-management']" #source-management>
          <slot name="source-management" />
        </template>
      </MarketDataManagementDialog>
    </div>
    <div class="top-toolbar__actions" role="group" aria-label="布局与图表操作">
    <div class="layout-actions">
      <LayoutMenu :controller="layoutController ?? null" />
    </div>
    <div class="chart-actions">
      <BaseTooltip v-if="showBackButton" content="返回" placement="bottom">
        <button
          type="button"
          class="control-button history-button"
          aria-label="返回"
          @click="emit('back')"
        >
          <IconTablerArrowLeft class="history-button__icon" aria-hidden="true" />
        </button>
      </BaseTooltip>
      <CommandTooltip content="撤回" command="drawing.undo" placement="bottom">
        <button
          type="button"
          class="control-button history-button"
          aria-label="撤回"
          :disabled="!canUndoDrawing"
          @click="emit('undoDrawing')"
        >
          <IconTablerArrowBackUp class="history-button__icon" aria-hidden="true" />
        </button>
      </CommandTooltip>
      <CommandTooltip content="重做" command="drawing.redo" placement="bottom">
        <button
          type="button"
          class="control-button history-button"
          aria-label="重做"
          :disabled="!canRedoDrawing"
          @click="emit('redoDrawing')"
        >
          <IconTablerArrowForwardUp class="history-button__icon" aria-hidden="true" />
        </button>
      </CommandTooltip>
      <CommandTooltip :content="isFullscreen ? '退出全屏' : '全屏显示'" command="view.fullscreen" placement="bottom">
        <button
          type="button"
          class="control-button history-button"
          :aria-label="isFullscreen ? '退出全屏' : '全屏显示'"
          :aria-pressed="!!isFullscreen"
          @click="emit('toggleFullscreen')"
        >
          <IconTablerMinimize v-if="isFullscreen" class="history-button__icon" aria-hidden="true" />
          <IconTablerMaximize v-else class="history-button__icon" aria-hidden="true" />
        </button>
      </CommandTooltip>
      <span v-if="screenshotMessage" class="screenshot-message" role="status">
        {{ screenshotMessage }}
      </span>
      <CommandTooltip :content="screenshotLabel" placement="bottom" command="chart.snapshot">
        <button
          v-bind="screenshotMenu.buttonProps.value"
          type="button"
          class="control-button screenshot-button"
          :aria-label="screenshotLabel"
          :disabled="screenshotCapturing"
        >
          <IconTablerCamera class="screenshot-button__icon" aria-hidden="true" />
        </button>
      </CommandTooltip>
      <MenuSurface
        v-bind="screenshotMenu.menuProps.value"
        :label="screenshotLabel"
        :groups="screenshotMenuGroups"
        placement="bottom"
        @select="onScreenshotSelect"
      />
    </div>
    </div>
    <div v-if="$slots.end" class="top-toolbar__host"><slot name="end" /></div>
  </div>
</template>

<script setup lang="ts">
  import '@vue-src/components/common/menu/control-button.css'

  import { FOOTPRINT_SHAPE } from '@363045841yyt/klinechart-core'
  import type { ChartSettings } from '@363045841yyt/klinechart-core/config'
  import type { ChartController } from '@363045841yyt/klinechart-core/controllers'
  import type { KLinePeriod } from '@363045841yyt/klinechart-core/market-data'
  import CommandTooltip from '@vue-src/components/commands/CommandTooltip.vue'
  import BaseIconButton from '@vue-src/components/common/button/BaseIconButton.vue'
  import type { DropMenuGroup } from '@vue-src/components/common/menu/DropMenu.vue'
  import MenuSurface from '@vue-src/components/common/menu/MenuSurface.vue'
  import { useMenuButton } from '@vue-src/components/common/menu/useMenuButton.js'
  import BaseTooltip from '@vue-src/components/common/overlay/BaseTooltip.vue'
  import IndicatorTemplateMenu from '@vue-src/components/indicator/template/impl/IndicatorTemplateMenu.vue'
  import LayoutMenu from '@vue-src/components/layout/LayoutMenu.vue'
  import MarketDataManagementDialog from '@vue-src/components/market/MarketDataManagementDialog.vue'
  import CompareSymbolSelector from '@vue-src/components/symbol/CompareSymbolSelector.vue'
  import type { SymbolItem } from '@vue-src/components/symbol/SymbolSelector.vue'
  import SymbolSelector from '@vue-src/components/symbol/SymbolSelector.vue'
  import {
    type ChartScreenshotAction,
    chartScreenshotActions,
    chartScreenshotLabels,
  } from '@vue-src/composables/chart/useChartScreenshot.js'
  import type { AggregationSourceDefinition } from '@vue-src/composables/market/useAggregationSources.js'
  import type { SymbolSearchFn } from '@vue-src/composables/symbol/useSymbolSearch.js'
  import { computed, ref } from 'vue'
  import IconTablerArrowBackUp from '~icons/tabler/arrow-back-up'
  import IconTablerArrowForwardUp from '~icons/tabler/arrow-forward-up'
  import IconTablerArrowLeft from '~icons/tabler/arrow-left'
  import IconTablerCamera from '~icons/tabler/camera'
  import IconTablerClipboard from '~icons/tabler/clipboard'
  import IconTablerDownload from '~icons/tabler/download'
  import IconTablerMaximize from '~icons/tabler/maximize'
  import IconTablerMinimize from '~icons/tabler/minimize'
  import IconTablerRewindBackward10 from '~icons/tabler/rewind-backward-10'
  import IconTablerSettings from '~icons/tabler/settings'
  import KLineAdjustmentDropdown, { type KLineAdjustment } from './KLineAdjustmentDropdown.vue'
  import KLineLevelDropdown from './KLineLevelDropdown.vue'
  import KLineShapeDropdown from './KLineShapeDropdown.vue'
  import { isKLineLevel, type KLineLevel } from './kLineLevel'

  export type { SymbolItem }

  type SelectableKLinePeriod = Extract<KLinePeriod, KLineLevel>

  const toolbarRef = ref<HTMLElement | null>(null)
  const showSourceDialog = ref(false)

  const screenshotMenuGroups: ReadonlyArray<DropMenuGroup> = [
    {
      id: chartScreenshotLabels.capture,
      label: chartScreenshotLabels.capture,
      items: [
        {
          id: chartScreenshotActions.download,
          label: chartScreenshotLabels.download,
          icon: IconTablerDownload,
        },
        {
          id: chartScreenshotActions.copy,
          label: chartScreenshotLabels.copy,
          icon: IconTablerClipboard,
        },
      ],
    },
  ]

  /** 将 DropMenu 的选项映射为截图动作，交由图表组件执行。 */
  function onScreenshotSelect(_groupId: string, action: string): void {
    if (action === chartScreenshotActions.download || action === chartScreenshotActions.copy) {
      emit('screenshot', action)
    }
  }

  let isDown = false
  let startX = 0
  let scrollLeft = 0

  function onMouseDown(e: MouseEvent) {
    const el = toolbarRef.value
    if (!el) return
    isDown = true
    startX = e.pageX - el.getBoundingClientRect().left
    scrollLeft = el.scrollLeft
    el.style.cursor = 'grabbing'
    el.style.userSelect = 'none'
  }

  function onMouseMove(e: MouseEvent) {
    if (!isDown) return
    const el = toolbarRef.value
    if (!el) return
    e.preventDefault()
    const x = e.pageX - el.getBoundingClientRect().left
    const walk = x - startX
    el.scrollLeft = scrollLeft - walk
  }

  function onMouseUp() {
    if (!isDown) return
    isDown = false
    const el = toolbarRef.value
    if (!el) return
    el.style.cursor = ''
    el.style.userSelect = ''
  }

  /** 横向手势由浏览器原生处理；仅将纵向滚轮映射到可滚动的横向空间。 */
  function onWheel(event: WheelEvent) {
    if (event.ctrlKey || event.deltaX !== 0 || event.deltaY === 0) return
    const el = toolbarRef.value
    if (!el) return
    const maxScroll = el.scrollWidth - el.clientWidth
    if (
      maxScroll <= 0 ||
      (event.deltaY < 0 && el.scrollLeft <= 0) ||
      (event.deltaY > 0 && el.scrollLeft >= maxScroll)
    )
      return
    event.preventDefault()
    el.scrollLeft += event.deltaY
  }

  const props = withDefaults(
    defineProps<{
      layoutController?: ChartController | null
      symbol?: string
      symbolItem?: SymbolItem
      kLineLevel?: string
      kLineAdjust?: string
      kLineShape?: ChartSettings['klineShape']
      replayActive?: boolean
      /** 当前品种不支持、需要在形态菜单中置灰的取值。 */
      kLineShapeDisabled?: readonly string[]
      symbols?: SymbolItem[]
      search?: SymbolSearchFn<SymbolItem>
      symbolLoading?: boolean
      symbolError?: boolean
      symbolRetrying?: boolean
      symbolErrorMessage?: string
      overlaySymbols?: string[]
      overlaySymbolItems?: SymbolItem[]
      comparisonColors?: ReadonlyMap<string, string>
      comparisonLoading?: boolean
      showBackButton?: boolean
      screenshotCapturing?: boolean
      canUndoDrawing?: boolean
      canRedoDrawing?: boolean
      isFullscreen?: boolean
      screenshotMessage?: string | null
      aggregationSources?: ReadonlyArray<AggregationSourceDefinition>
      enabledSourceNames?: ReadonlySet<string>
      watchlistKeys?: ReadonlySet<string>
    }>(),
    {
      aggregationSources: () => [],
      enabledSourceNames: () => new Set<string>(),
      watchlistKeys: () => new Set<string>(),
      kLineShapeDisabled: () => [],
    },
  )

  const emit = defineEmits<{
    (e: 'kLineShapeChange', shape: NonNullable<ChartSettings['klineShape']>): void
    (e: 'addOverlaySymbol', item: SymbolItem): void
    (e: 'removeOverlaySymbol', code: string): void
    (e: 'kLineLevelChange', level: KLineLevel): void
    (e: 'kLineAdjustChange', adjust: KLineAdjustment): void
    (e: 'symbolChange', symbol: SymbolItem): void
    (e: 'addWatchlist', symbol: SymbolItem): void
    (e: 'back'): void
    (e: 'undoDrawing'): void
    (e: 'redoDrawing'): void
    (e: 'toggleFullscreen'): void
    (e: 'footprintSettings'): void
    (e: 'toggleIndicator'): void
    (e: 'toggleReplay'): void
    (e: 'screenshot', action: ChartScreenshotAction): void
  }>()

  const displaySymbol = computed(() => props.symbol?.trim() ?? '')

  /** 截图菜单与按钮共用同一份标签：进行中提示状态，其余时候提示动作。 */
  const screenshotLabel = computed(() =>
    props.screenshotCapturing ? chartScreenshotLabels.capturing : chartScreenshotLabels.capture,
  )
  const screenshotMenu = useMenuButton()

  /** 当前品种可展示的周期；undefined 表示尚未迁移能力模型。 */
  const supportedKLineLevels = computed<ReadonlyArray<KLineLevel> | undefined>(() => {
    const capabilities = props.symbolItem?.capabilities
    if (!capabilities) return undefined
    return [
      ...(capabilities.timeShare ? (['timeshare'] as const) : []),
      ...((capabilities.timeShareRange?.maxTradingDays ?? 0) >= 5
        ? (['5daytimeshare'] as const)
        : []),
      ...(capabilities.bars?.periods.filter((period): period is SelectableKLinePeriod =>
        isKLineLevel(period),
      ) ?? []),
    ]
  })

  /** 当前品种可展示的复权方式；undefined 表示尚未迁移能力模型。 */
  const supportedAdjustments = computed<ReadonlyArray<KLineAdjustment> | undefined>(
    () => props.symbolItem?.capabilities?.bars?.adjustments,
  )

  // Symbol pool comes exclusively from props — driven by the controller's symbolCatalog.
  // If no symbols are provided, the picker displays an empty list (no hardcoded fallback).
  const symbolPool = computed<SymbolItem[]>(() => props.symbols ?? [])

  function onSymbolSelectorChange(item: SymbolItem) {
    emit('symbolChange', item)
  }
</script>


<style scoped>
  .top-toolbar {
    position: relative;
    /* 行高与 AgentHeader 同源，行内控件高度由外壳下发，两列表头才对得齐。 */
    --control-button-height: var(--workbench-header-control-size, 30px);
    height: var(--klc-density-comfortable, 40px);
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 0 8px;
    border: 0;
    background: var(--klc-color-ui-surround-background);
    box-sizing: border-box;
    user-select: none;
  }

  .top-toolbar__controls {
    flex: 1 1 auto;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 0;
    height: 100%;
    overflow-x: auto;
    overflow-y: hidden;
    scrollbar-width: none;
  }

  /* 宿主控件保持可访问，不参与图表控件区的拖动与横向滚动。 */
  .top-toolbar__host {
    display: flex;
    align-items: center;
    flex: 0 0 auto;
    min-width: 0;
    height: 100%;
  }

  .top-toolbar__controls::-webkit-scrollbar {
    display: none;
  }

  /* 固定操作不能把行情控件挤到零宽；两组都保留独立可滚动区域，键盘聚焦自动显露控件。 */
  .top-toolbar__actions {
    display: flex;
    align-items: center;
    flex: 0 1 auto;
    min-width: 0;
    max-width: 50%;
    overflow-x: auto;
    overflow-y: hidden;
    scrollbar-width: none;
  }

  .top-toolbar__actions::-webkit-scrollbar {
    display: none;
  }

  /* 分组线两侧留出等宽间距：线前由 margin 提供，线后由各组的 padding-left 提供。 */
  .top-toolbar__actions > * + * {
    margin-left: 4px;
  }

  .top-toolbar__item {
    position: relative;
    flex: 0 0 auto;
  }

  .top-toolbar__item + .top-toolbar__item {
    margin-left: 4px;
    padding-left: 5px;
  }

  .top-toolbar__item + .top-toolbar__item::before {
    content: '';
    position: absolute;
    left: 0;
    top: 50%;
    height: 22px;
    width: 1px;
    transform: translateY(-50%);
    background: var(--klc-color-ui-border);
  }

  /* 工具栏里的 control-button（品种、比较、下拉、截图、历史）统一外观；
     通过变量向下继承，不再穿透子组件去写样式。 */
  .top-toolbar {
    --control-button-height: 30px;
    --control-button-inline-padding: 10px;
    --control-button-radius: 4px;
    --control-button-active-background: var(--klc-color-ui-hover);
    --control-button-focus-background: transparent;
    --control-button-focus-shadow: none;
    --control-button-focus-outline: 2px solid var(--klc-color-ui-focus);
    --control-button-focus-outline-offset: -2px;
  }

  /* 截图入口只保留图标。 */
  .screenshot-button {
    --control-button-inline-padding: 0px;
    --control-button-min-width: 30px;
  }

  /* 足迹设置只保留图标与变色提示，点击区域保持紧凑。 */
  .top-toolbar .footprint-settings-button {
    --base-icon-button-size: 24px;
    --base-icon-button-radius: 0;
    --base-icon-button-color: var(--klc-color-ui-muted);
    --base-icon-button-hover-color: var(--klc-color-ui-accent);
    --base-icon-button-hover-bg: transparent;
  }

  .footprint-settings-button__icon {
    width: 14px;
    height: 14px;
  }

  .layout-actions {
    display: flex;
    align-items: center;
    flex: 0 0 auto;
    border-left: 1px solid var(--klc-color-ui-border);
    padding-left: 4px;
  }


  .chart-actions {
    flex: 0 0 auto;
    display: flex;
    align-items: center;
    gap: 2px;
    border-left: 1px solid var(--klc-color-ui-border);
    padding-left: 4px;
    --control-button-color: var(--klc-color-ui-muted);
  }

  .chart-actions .history-button {
    width: 30px;
    min-width: 30px;
    padding: 0;
  }

  .screenshot-button__icon {
    width: 18px;
    height: 18px;
  }

  .history-button__icon {
    width: 18px;
    height: 18px;
  }

  .screenshot-message {
    color: var(--klc-color-ui-text);
    font-size: 12px;
  }

  .replay-trigger {
    gap: var(--klc-space-4, 4px);
    padding: 0 var(--klc-space-8, 8px);
  }

  .replay-trigger.is-active {
    color: var(--klc-color-ui-accent);
    background: var(--klc-color-ui-hover);
  }

  .replay-trigger__icon {
    width: var(--klc-space-16, 16px);
    height: var(--klc-space-16, 16px);
    flex: 0 0 auto;
  }
</style>
