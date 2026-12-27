<template>
  <div
    ref="chartWrapperRef"
    class="chart-wrapper"
    :class="{ 'chart-wrapper--flush': mobileMenuVisible }"
    :data-theme="chartTheme"
    :style="[themeCssVars, { colorScheme: chartTheme }]"
    @keydown.alt.enter.prevent="multiGrid.toggleMaximize()"
  >
    <div class="chart-workspace">
      <div v-if="mobileMenuVisible" class="mobile-top-toolbar">
        <div v-if="slots['toolbar-start']" class="mobile-top-toolbar__host">
          <slot name="toolbar-start" />
        </div>
        <div class="mobile-top-toolbar__context">
          <SymbolSelector
            :symbol="currentSymbol"
            :selected-item="currentSymbolItem ?? undefined"
            :symbols="symbolPool"
            :search="searchSymbols"
            :loading="symbolStatus === 'loading'"
            :error="symbolStatus === 'error'"
            :retrying="symbolRetrying"
            :error-message="symbolErrorMessage || undefined"
            :aggregation-sources="aggregationSources"
            :enabled-source-names="enabledSourceNameSet"
            :watchlist-keys="watchlistKeys"
            picker-presentation="fullscreen"
            @change="onSymbolChange"
            @add-watchlist="addWatchlistItem"
            @manage-sources="openSettings({ page: 'connections' })"
          />
          <button
            type="button"
            class="control-button mobile-top-toolbar__period"
            :aria-expanded="periodSheetOpen"
            aria-haspopup="dialog"
            @click="togglePeriodSheet"
          >
            <span class="mobile-top-toolbar__period-label">{{ periodLabel }}</span>
            <IconChevronDown :size="16" aria-hidden="true" />
          </button>
        </div>
        <div class="mobile-top-toolbar__spacer"></div>
        <div v-if="slots['mobile-topbar-actions']" class="mobile-top-toolbar__actions">
          <slot name="mobile-topbar-actions" />
        </div>
        <div v-if="slots['toolbar-end']" class="mobile-top-toolbar__host">
          <slot name="toolbar-end" />
        </div>
      </div>
      <TopToolbar
        v-if="!mobileMenuVisible"
        :layout-controller="controller"
        :is-fullscreen="isFullscreen"
        :fullscreen-supported="fullscreenSupported"
        @toggle-fullscreen="handleToggleFullscreen"
        @toggle-indicator="onToggleIndicator"
        @footprint-settings="openSettings({ page: 'footprint' })"
        @manage-sources="openSettings({ page: 'connections' })"
        :can-undo-drawing="canUndoDrawing"
        :can-redo-drawing="canRedoDrawing"
        @undo-drawing="controller?.undoDrawing()"
        @redo-drawing="controller?.redoDrawing()"
        :symbol="currentSymbol"
        :symbol-item="currentSymbolItem ?? undefined"
        :symbols="symbolPool"
        :search="searchSymbols"
        :k-line-level="kLineLevel"
        :k-line-adjust="kLineAdjust"
        :k-line-shape="kLineShape"
        :volume-profile-mode="volumeProfileMode"
        :k-line-shape-disabled="kLineShapeDisabled"
        :symbol-loading="symbolStatus === 'loading'"
        :symbol-error="symbolStatus === 'error'"
        :symbol-retrying="symbolRetrying"
        :symbol-error-message="symbolErrorMessage || undefined"
        :overlay-symbols="overlaySymbols"
        :overlay-symbol-items="overlaySymbolItems"
        :comparison-colors="comparisonColorsMap"
        :comparison-loading="comparisonLoading"
        :aggregation-sources="aggregationSources"
        :enabled-source-names="enabledSourceNameSet"
        :watchlist-keys="watchlistKeys"
        :show-back-button="isTimeShareView"
        :screenshot-capturing="isCapturing"
        :screenshot-message="screenshotMessage"
        @screenshot="captureScreenshot"
        @add-overlay-symbol="onAddOverlaySymbol"
        @remove-overlay-symbol="onRemoveOverlaySymbol"
        @k-line-level-change="onKLineLevelChange"
        @k-line-adjust-change="onKLineAdjustChange"
        @k-line-shape-change="onKLineShapeChange"
        @volume-profile-mode-change="onVolumeProfileModeChange"
        @symbol-change="onSymbolChange"
        @add-watchlist="addWatchlistItem"
        @back="onBackFromTimeShare"
      >
        <template v-if="slots['toolbar-start']" #start>
          <slot name="toolbar-start" />
        </template>
        <template v-if="slots['toolbar-end']" #end>
          <slot name="toolbar-end" />
        </template>
      </TopToolbar>
      <div v-if="layoutSaveError" role="alert">{{ layoutSaveError }}</div>
      <div ref="chartStageRef" class="chart-stage">
        <LeftToolbar
          v-if="!mobileMenuVisible"
          :scripts-enabled="props.scriptsEnabled"
          :scripts-ready="scriptEditorSession.ready.value"
          :effective-settings="chartSettings"
          :drawing-tool-id="drawingToolId"
          :group-memory="drawingToolbar.groupMemory"
          :magnet-mode="magnetMode"
          :resume-magnet-mode="drawingToolbar.resumeMagnetMode"
          :continuous-drawing="continuousDrawing"
          :has-drawings="drawings.length > 0"
          :has-indicators="activeIndicators.length > 0"
          :all-drawings-hidden="allDrawingsHidden"
          :global-drawing-locked="globalDrawingLock"
          :is-range-select-mode="isRangeSelectMode"
          :hidden-tools="hiddenDrawingTools"
          @select-tool="handleSelectTool"
          @set-magnet-mode="setMagnetMode"
          @set-continuous-drawing="setContinuousDrawing"
          @open-script-editor="openBlankScriptEditor"
          @clear-drawings="controller?.clearDrawings()"
          @clear-indicators="clearAllIndicators"
          @set-global-drawing-lock="onSetGlobalDrawingLock"
          @set-all-drawings-visible="onSetAllDrawingsVisible"
          @open-command-palette="toggleCommandPalette"
        />
        <div class="chart-right">
          <div
            class="chart-grid-stage"
            :style="gridStyle"
            :class="{
              'is-multi': multiGrid.paneCount.value > 1 && multiGrid.maximizedCellId.value === null,
            }"
          >
            <div
              ref="chartMainRef"
              v-show="
                multiGrid.maximizedCellId.value === null ||
                multiGrid.maximizedCellId.value === 'cell-0'
              "
              class="chart-main"
              :class="{
                'is-grid-focused':
                  multiGrid.paneCount.value > 1 && multiGrid.activeCellId.value === 'cell-0',
              }"
              :style="[{ '--chart-plot-bottom': `${timeAxisHeight}px` }, primaryGridStyle]"
              @pointerdown="multiGrid.focusCell('cell-0')"
              @pointerleave="multiGrid.broadcastCrosshair('cell-0', null)"
            >
            <ChartNavigation
              v-if="hasPrimarySymbol"
              :controller="controller"
              :busy="chartInteractionBusy"
              :style="{
                bottom: 'var(--chart-plot-bottom)',
                '--chart-nav-offset-x': `${navOffsetX}px`,
              }"
            />
            <MenuSurface
              v-bind="chartMenu.bindings.value"
              :label="contextMenuSource.kind === 'indicator' ? '更多指标操作' : '图表菜单'"
              :offset="contextMenuSource.kind === 'indicator' ? 4 : undefined"
              :groups="contextMenuGroups"
              :restore-focus-to="containerRef"
              @select="onContextMenuSelect"
            />
            <MenuSurface
              v-bind="timeframeMenu.bindings.value"
              label="更细周期"
              :groups="timeframeMenuGroups"
              :restore-focus-to="containerRef"
              @select="onTimeframeMenuSelect"
            />
            <MenuSurface
              label="移动指标"
              :open="legendMoveMenuOpen"
              :anchor="legendMoveMenuAnchor"
              :offset="legendMoveMenuOffset"
              :groups="legendMoveMenuGroups"
              :restore-focus-to="containerRef"
              @update:open="onLegendMoveMenuUpdateOpen"
              @select="onLegendMoveMenuSelect"
            />
            <a
              class="chart-brand"
              :href="PROJECT_REPOSITORY_URL"
              target="_blank"
              rel="noopener noreferrer"
              :style="{
                '--chart-brand-axis-width': `${leftAxisHostWidth}px`,
              }"
              :aria-label="BRAND_NAME"
            >
              <!-- 品牌主标与 docs/brand/canonical/kcq-symbol-mono.svg 同源，按当前文字色填充绘制。 -->
              <svg
                class="chart-brand-mark"
                :viewBox="brandMarkViewBox"
                aria-hidden="true"
                focusable="false"
              >
                <path :d="BRAND_MARK_PATH" fill="currentColor" />
              </svg>
              <span>{{ BRAND_NAME }}</span>
            </a>
            <div
              ref="leftAxisLayerRef"
              v-show="leftAxisHostWidth > 0"
              class="left-axis-host"
              :style="{ width: leftAxisHostWidth + 'px' }"
              aria-label="左侧坐标轴"
            >
              <PaneAxisControls
                v-for="band in leftAxisBands"
                :key="band.key"
                :controller="controller"
                :band="band"
                :host-width="leftAxisHostWidth"
                :hovered-axis-id="hoveredAxisId"
              />
            </div>
            <div class="pane-separator-layer" aria-hidden="true">
              <div
                v-for="line in paneSeparatorLines"
                :key="line.id"
                class="pane-separator-line"
                :data-pane-id="line.id"
                :style="{ top: `${line.top}px` }"
              ></div>
            </div>
            <div ref="tooltipLayerRef" class="tooltip-layer"></div>
            <div
              ref="containerRef"
              tabindex="0"
              class="chart-container"
              @dblclick="onDoubleClick"
              @contextmenu="onChartContextMenu"
            >
              <div class="scroll-content">
                <div ref="canvasLayerRef" class="canvas-layer">
                  <AlertLinesOverlay
                    v-if="alertLines.length"
                    :lines="alertLines"
                    @disable="disableAlert"
                    @edit="openAlertEditor"
                    @drag-start="beginAlertDrag"
                    @drag-move="moveAlertDrag"
                    @drag-end="endAlertDrag"
                  />
                  <!-- 首帧就给出最终几何：默认 300×150 的 canvas 会在第一次绘制帧被改尺寸，造成底部时间轴的位移。 -->
                  <canvas
                    ref="xAxisCanvasRef"
                    class="x-axis-canvas"
                    :style="{ width: '100%', height: `${timeAxisHeight}px` }"
                  ></canvas>

                  <div
                    v-if="hasLegendSlot && legendContext"
                    class="main-legend-overlay"
                    :style="legendOverlayStyle"
                  >
                    <slot name="legend" v-bind="legendContext" />
                  </div>

                  <CanvasToolbarStack v-show="!drawingPointerActive">
                    <RangeSelectionExport
                      v-if="rangeSelectionReady"
                      v-model:start-date="customStartDate"
                      v-model:end-date="customEndDate"
                      :start-label="rangeSelectionStartLabel"
                      :end-label="rangeSelectionEndLabel"
                      :count="rangeSelectionCount"
                      :return-rate="rangeSelectionReturnRate"
                      @export="exportRangeToCsv"
                      @clear="clearRangeSelection"
                      @batch-setting="openBatchStock"
                    />
                    <DrawingStyleToolbar
                      v-if="selectedDrawings.length > 0 || isEditingLineLabel"
                      :drawings="selectedDrawings"
                      :editable-style-keys="selectedDrawingStyleKeys"
                      :line-label-position="isEditingLineLabel ? lineLabelPosition : undefined"
                      :template-names="canvasTemplateNames"
                      :template-error="canvasTemplateError"
                      :template-saved="canvasTemplateSavedName"
                      :can-use-templates="canUseCanvasTemplates"
                      @open-templates="reloadCanvasTemplates"
                      @save-template="openCanvasTemplateSave"
                      @apply-template="applyCanvasTemplate"
                      @delete-template="deleteCanvasTemplate"
                      @save-existing-template="saveCanvasTemplateExisting"
                      @update-style="onUpdateDrawingStyle"
                      @delete="onDeleteDrawing"
                      @toggle-lock="onToggleDrawingLock"
                      @hide="onHideSelectedDrawings"
                      @copy="onCopyDrawings"
                      @clone="onCloneDrawings"
                      @update-line-label-position="setLineLabelPosition"
                      @open-settings="openDrawingSettings"
                    />
                  </CanvasToolbarStack>
                  <div
                    v-if="lineLabelTarget"
                    class="drawing-line-label-editor"
                    :class="{ 'is-placeholder': !isEditingLineLabel && !lineLabelTarget.text }"
                    :style="lineLabelEditorStyle"
                    @pointerdown.stop
                    @pointermove.stop
                    @pointerup.stop
                    @click.stop="openLineLabelEditor"
                  >
                    <button
                      v-if="!isEditingLineLabel"
                      type="button"
                      class="drawing-line-label-editor__prompt"
                    >
                      {{ lineLabelTarget.text || '+ 添加文本' }}
                    </button>
                    <input
                      v-else
                      ref="lineLabelInput"
                      v-model="lineLabelDraft"
                      class="drawing-line-label-editor__input"
                      type="text"
                      maxlength="200"
                      aria-label="线段文本"
                      @blur="saveLineLabel"
                      @keydown.enter.prevent="saveLineLabel"
                      @keydown.escape.prevent="cancelLineLabelEditor"
                    />
                  </div>
                </div>
                <div
                  v-if="rangeSelectionOverlayStyle"
                  class="range-selection-overlay"
                  :class="{ 'is-dragging': rangeSelection.isDragging }"
                  :style="rangeSelectionOverlayStyle"
                  aria-label="已选择的 K 线区间"
                >
                  <div
                    v-if="rangeSelectionReady"
                    class="range-selection-handle range-selection-handle--left"
                    @pointerdown.stop="onEdgePointerDown('left', $event)"
                    @pointermove.stop="onEdgePointerMove($event)"
                    @pointerup.stop="onEdgePointerUp($event)"
                  />
                  <div
                    v-if="rangeSelectionReady"
                    class="range-selection-handle range-selection-handle--right"
                    @pointerdown.stop="onEdgePointerDown('right', $event)"
                    @pointermove.stop="onEdgePointerMove($event)"
                    @pointerup.stop="onEdgePointerUp($event)"
                  />
                </div>
              </div>
            </div>
            <Teleport v-if="tooltipLayerRef" :to="tooltipLayerRef">
              <template v-if="hasKLineTooltipSlot">
                <div
                  v-if="showExternalKLineTooltip"
                  class="kline-tooltip-host"
                  :class="{ 'is-draggable': isTooltipDraggable }"
                  :style="externalKLineTooltipStyle"
                  @pointerdown="onTooltipPointerDown"
                  @dblclick="onTooltipDblClick"
                >
                  <slot
                    name="kline-tooltip"
                    :hover-data="externalHoveredKLine!"
                    :symbol="currentSymbolCode"
                    :hovered-index="externalInteractionState.hoveredIndex"
                    :data="chartData"
                    :up-color="tooltipColors.upColor"
                    :down-color="tooltipColors.downColor"
                  />
                </div>
              </template>
              <div
                v-else
                ref="tooltipContentRef"
                class="kline-tooltip"
                :class="{ 'is-draggable': isTooltipDraggable }"
                style="display: none"
                @pointerdown="onTooltipPointerDown"
                @dblclick="onTooltipDblClick"
              ></div>
            </Teleport>
            <div
              class="right-axis-host"
              :style="{ width: axisHostWidth + 'px' }"
              @contextmenu.prevent
            >
              <PaneAxisControls
                v-for="band in rightAxisBands"
                :key="band.key"
                :controller="controller"
                :band="band"
                :host-width="axisHostWidth"
                :hovered-axis-id="hoveredAxisId"
              />
            </div>
            </div>
            <SecondaryChartPane
              v-for="(cellId, cellIdx) in multiGrid.secondaryCellIds.value"
              v-show="
                multiGrid.maximizedCellId.value === null ||
                multiGrid.maximizedCellId.value === cellId
              "
              :key="cellId"
              :cell-id="cellId"
              :runtime="props.runtime"
              :primary-spec="controllerSymbols[0] ?? null"
              :default-period="secondaryDefaultPeriod(cellIdx)"
              :theme="chartTheme"
              :renderer-backend="secondaryRendererBackend"
              :focused="multiGrid.activeCellId.value === cellId"
              :maximized="multiGrid.maximizedCellId.value === cellId"
              :sync-symbol="multiGrid.sync.value.symbol"
              :sync-interval="multiGrid.sync.value.interval"
              :sync-crosshair="multiGrid.sync.value.crosshair"
              :sync-time-range="multiGrid.sync.value.timeRange"
              :synced-range="primaryVisibleRange"
              :crosshair-broadcast="multiGrid.crosshairBroadcast.value"
              @focus="multiGrid.focusCell(cellId)"
              @toggle-maximize="multiGrid.toggleMaximize(cellId)"
              @controller-ready="onSecondaryControllerReady"
              @period-change="onSecondaryPeriodChange"
              @crosshair-move="onSecondaryCrosshairMove"
            />
          </div>
          <RangePresetBar
            v-if="!mobileMenuVisible"
            :controller="controller"
            :supported-periods="supportedPeriods"
          />
        </div>
      </div>
      <MobileMenuDock v-if="mobileMenuVisible" @settings="openSettingsFromMobileDock" />
      <MobileMenuSheet
        v-if="mobileMenuVisible"
        :menus="mobileMenus"
        @select="handleMobileMenuSelect"
      />
    </div>
    <MobilePeriodSheet
      v-if="mobileMenuVisible"
      :open="periodSheetOpen"
      :level="kLineLevel"
      :supported-levels="mobileSupportedLevels"
      :adjust="kLineAdjust"
      :supported-adjustments="mobileSupportedAdjustments"
      :controller="controller"
      :supported-periods="supportedPeriods"
      @update:open="onPeriodSheetOpenChange"
      @select-level="onPeriodLevelSelect"
      @select-adjust="onPeriodAdjustSelect"
    />
    <MobileLayoutSheet
      v-if="mobileMenuVisible"
      :open="layoutSheetOpen"
      :controller="controller"
      @update:open="onLayoutSheetOpenChange"
    />
    <IndicatorTemplateMenu
      v-if="mobileMenuVisible"
      ref="mobileTemplateRef"
      dialog-only
      :controller="controller"
      @toggle-indicator="onToggleIndicator"
    />
    <CompareSymbolSelector
      v-if="mobileMenuVisible"
      ref="mobileCompareRef"
      dialog-only
      picker-presentation="fullscreen"
      :symbols="symbolPool"
      :search="searchSymbols"
      :selected="overlaySymbols"
      :selected-items="overlaySymbolItems"
      :comparison-colors="comparisonColorsMap"
      :comparison-loading="comparisonLoading"
      :aggregation-sources="aggregationSources"
      :enabled-source-names="enabledSourceNameSet"
      @add="onAddOverlaySymbol"
      @remove="onRemoveOverlaySymbol"
      @manage-sources="openSettings({ page: 'connections' })"
    />
    <ExportProgressDialog :progress="exportingProgress" @close="exportingProgress = null" />
    <BatchStockDialog
      :show="batchStockOpen"
      @close="closeBatchStock"
      @apply="onBatchApply"
    />
    <DrawingSettingsDialog
      v-if="editingDrawing"
      :show="showDrawingSettingsDialog"
      :drawings="editingDrawing ? [editingDrawing] : []"
      :reading="editingDrawingSettings"
      @preview="onPreviewEditingDrawingSettings"
      @confirm="onConfirmEditingDrawingSettings"
      @cancel="onCancelEditingDrawingSettings"
    />
    <DrawingTemplateSaveDialog
      :show="showCanvasTemplateSave"
      :busy="canvasTemplateBusy"
      :error="canvasTemplateError"
      @close="showCanvasTemplateSave = false"
      @save="saveCanvasTemplate"
    />
    <IndicatorSelector
      :scripts-enabled="scriptsAvailable"
      :definitions="runtime.definitions"
      ref="indicatorSelectorRef"
      :chart-controller="controller"
      :active-indicators="activeIndicators"
      :indicator-params="indicatorParams"
      :replace-pane-id="replacementPaneId"
      :replace-role="replacementRole"
      @toggle="handleIndicatorToggle"
      @update-params="handleUpdateParams"
      @replace="replaceLegend"
      @edit-code="openScriptEditor"
      @create-script="openBlankScriptEditor"
      @close="replacementPaneId = null"
    />
    <ApplicationSettings
      v-if="!hasSharedSettings"
      :controller="controller"
      :initial-settings="settings"
    >
      <template v-if="slots['source-management']" #source-management>
        <slot name="source-management" />
      </template>
    </ApplicationSettings>
    <CommandPalette
      :open="commandPaletteOpen"
      @update:open="setCommandPaletteOpen"
      @open-shortcuts="openShortcutSettingsFromPalette"
    />
    <ScriptEditorHost
      v-if="scriptEditorOpen"
      mode="dialog"
      :open="scriptEditorOpen"
      :page="scriptEditorPage"
      :tabs="scriptEditorSession.tabs.value"
      :active-tab-id="scriptEditorSession.activeTabId.value"
      @select-tab="onScriptEditorSelectTab"
      @close-tab="scriptEditorSession.closeTab($event)"
      @move-tab="scriptEditorSession.moveTab"
      :kind="scriptEditorSession.kind.value"
      :documents="scriptEditorSession.documents.value"
      :folders="scriptEditorSession.folders.value"
      :libraries="scriptEditorSession.libraries.value"
      @tree-action="onScriptEditorTreeAction"
      @open-script="openScriptEditor"
      @refresh-documents="scriptEditorSession.refreshDocuments()"
      @update:open="onScriptEditorOpenChange"
      @back="onScriptEditorBack"
      v-model:source="scriptEditorSource"
      v-model:trusted="scriptEditorTrusted"
      :error="scriptEditorError"
      :execution-error="scriptEditorExecutionError"
      :tree-error="scriptEditorTreeError"
      :logs="scriptEditorLogs"
      @clear-output="clearScriptEditorOutput"
      :saved="scriptEditorSaved"
      :identity="scriptEditorIdentity"
      :saving="scriptEditorSaving"
      :executing="scriptEditorSession.executing.value"
      @run="scriptEditorSession.run()"
      @add-to-chart="scriptEditorSession.addToChart()"
      @create-copy="createScriptCopy"
      :title="scriptEditorTitle"
      :detachable="scriptEditorWindowSupported"
      :theme="chartTheme"
      @save="saveScriptEditor"
      @open-window="openScriptEditorWindow"
    />
    <PriceAlertDialog v-if="priceAlertDialog" v-bind="priceAlertDialog" @close="priceAlertDialog = null" />
    <AlertRuleEditor
      v-if="alertEditor"
      :editor="alertEditor"
      @close="closeAlertEditor"
    />
    <ToastViewport />
  </div>
</template>

<script setup lang="ts">
  import type { SymbolSpec } from '@363045841yyt/klinechart-core'
  import {
    DEFAULT_DRAWING_TOOLBAR,
    type DrawingToolbarSnapshot,
    FOOTPRINT_SHAPE,
  } from '@363045841yyt/klinechart-core'
  import {
    type ChartSettings,
    normalizeSettings,
    type ThemeMode,
    TOOLTIP_POSITION_NONE,
  } from '@363045841yyt/klinechart-core/config'
  import {
    type ChartController,
    CURSOR_DRAWING_TOOL_ID,
    createChartController,
    createEmptyChartAxisLayout,
    type DrawingControlTarget,
    type DrawingLineLabelTarget,
    type DrawingToolId,
    isTimeShareDataView,
    type LegendOptions,
    type LegendTemplateContext,
    MagnetMode,
    type SettingsPatch,
    TIME_SHARE_PERIOD,
  } from '@363045841yyt/klinechart-core/controllers'
  import { bindChartInput, type ChartInputHooks } from '@363045841yyt/klinechart-core/input'
  import {
    isKLineAdjustment,
    KLineAdjustment,
    KLinePeriod,
  } from '@363045841yyt/klinechart-core/market-data'
  import { isIntradayKLinePeriod } from '@363045841yyt/klinechart-plot-contracts'
  import { BRAND_MARK_PATH, BRAND_MARK_VIEWBOX, BRAND_NAME } from '@vue-src/brandMark.js'
  import AlertLinesOverlay from '@vue-src/components/alert/AlertLinesOverlay.vue'
  import AlertRuleEditor from '@vue-src/components/alert/AlertRuleEditor.vue'
  import PriceAlertDialog from '@vue-src/components/alert/PriceAlertDialog.vue'
  import { useChartAlerts } from '@vue-src/composables/alerts/useChartAlerts.js'
  import { useAggregationSources } from '@vue-src/composables/market/useAggregationSources.js'
  import { provideThemeMode, THEME_MODE } from '@vue-src/composables/theme/useThemeMode.js'
  import { provideMarketDataContext } from '@vue-src/composables/market/useMarketDataContext.js'
  import { useMarketDataSourceCatalog } from '@vue-src/composables/market/useMarketDataSourceCatalog.js'
  import { provideToast, TOAST_STORE_KEY, useToast } from '@vue-src/composables/toast/useToast.js'
  import { useDeviceEnvironment } from '@vue-src/composables/useDeviceEnvironment.js'
  import { PROJECT_REPOSITORY_URL } from '@vue-src/productLinks.js'
  import {
    computed,
    defineAsyncComponent,
    inject,
    nextTick,
    onBeforeUpdate,
    onMounted,
    onUnmounted,
    provide,
    ref,
    shallowRef,
    useSlots,
    watch,
  } from 'vue'
  import ChartNavigation from './ChartNavigation.vue'
  import RangePresetBar from './RangePresetBar.vue'
  import SecondaryChartPane from './SecondaryChartPane.vue'

  if (!inject(TOAST_STORE_KEY, null)) provideToast()
  const toast = useToast()
  const slots = useSlots()
  // 外部 slot 需要 Vue 响应式 props；默认 tooltip 走直接 DOM 更新，避免高频 VNode patch。
  const hasKLineTooltipSlot = ref(Boolean(slots['kline-tooltip']))

  import './tooltip.css'
  import PaneAxisControls from '@vue-src/components/chart/settings/PaneAxisControls.vue'
  import CommandPalette from '@vue-src/components/commands/CommandPalette.vue'
  import ToastViewport from '@vue-src/components/common/feedback/ToastViewport.vue'
  import type { DropMenuGroup, MenuAnchor } from '@vue-src/components/common/menu/dropMenuTypes.js'
  import MenuSurface from '@vue-src/components/common/menu/MenuSurface.vue'
  import { useMenuAnchor } from '@vue-src/components/common/menu/useMenuAnchor.js'
  import DrawingSettingsDialog from '@vue-src/components/drawing/DrawingSettingsDialog.vue'
  import DrawingStyleToolbar from '@vue-src/components/drawing/DrawingStyleToolbar.vue'
  import DrawingTemplateSaveDialog from '@vue-src/components/drawing/settings/DrawingTemplateSaveDialog.vue'
  import ExportProgressDialog from '@vue-src/components/export/ExportProgressDialog.vue'
  import RangeSelectionExport from '@vue-src/components/export/RangeSelectionExport.vue'
  import IndicatorSelector from '@vue-src/components/indicator/IndicatorSelector.vue'
  import IndicatorTemplateMenu from '@vue-src/components/indicator/template/impl/IndicatorTemplateMenu.vue'
  import CompareSymbolSelector from '@vue-src/components/symbol/CompareSymbolSelector.vue'
  import SymbolSelector from '@vue-src/components/symbol/SymbolSelector.vue'
  import ApplicationSettings from '@vue-src/components/settings/impl/ApplicationSettings.vue'
  import {
    hasSettingsHost,
    openSettings as openSettingsInNavigation,
    provideSettingsHost,
  } from '@vue-src/components/settings/navigation/impl/settingsNavigation.js'
  import {
    type NavigationLayerKind,
    useOrProvideNavigationService,
  } from '@vue-src/features/navigation/index.js'
  import { useOrProvideHostShell } from '@vue-src/features/host-shell/index.js'
  import {
    MOBILE_MENU_ACTION,
    type MobileMenuId,
    type MobileMenus,
  } from '@vue-src/features/mobile-menu/types.js'
  import MobileMenuDock from '@vue-src/features/mobile-menu/impl/MobileMenuDock.vue'
  import MobileMenuSheet from '@vue-src/features/mobile-menu/impl/MobileMenuSheet.vue'
  import {
    buildMobileMenus,
    isMobileDrawingToolId,
    isMobileKLineShapeValue,
    isMobileVolumeProfileValue,
  } from '@vue-src/features/mobile-menu/impl/buildMobileMenus.js'
  import MobileLayoutSheet from '@vue-src/features/multi-chart/MobileLayoutSheet.vue'
  import MobilePeriodSheet from '@vue-src/features/mobile-toolbar/impl/MobilePeriodSheet.vue'
  import type { SettingsPageId, SettingsTarget } from '@vue-src/components/settings/types.js'
  import {
    formatKLineLevelLabel,
    type KLineLevel,
  } from '@vue-src/components/toolbar/kLineLevel.js'
  import {
    resolveSupportedKLineAdjustments,
    resolveSupportedKLineLevels,
  } from '@vue-src/components/toolbar/kLineOptions.js'
  import { IconChevronDown } from '@vue-src/icons/index.js'
  import CanvasToolbarStack from './CanvasToolbarStack.vue'

  const ScriptEditorHost = defineAsyncComponent(
    () => import('@vue-src/components/script/ScriptEditorHost.vue'),
  )

  import BatchStockDialog from '@vue-src/components/symbol/BatchStockDialog.vue'
  import LeftToolbar from '@vue-src/components/toolbar/LeftToolbar.vue'
  import TopToolbar, { type SymbolItem } from '@vue-src/components/toolbar/TopToolbar.vue'
  import { RANGE_SELECT_UI_TOOL_ID } from '@vue-src/components/toolbar/toolbarToolIds.js'
  import type { ToolbarToolId } from '@vue-src/components/toolbar/useDrawingToolbar.js'
  import {
    backToScriptFiles,
    dismissScriptEditor,
    openScriptEditor as openScriptEditorInNavigation,
    scriptEditorLayerOf,
    scriptEditorPageOf,
  } from '@vue-src/composables/chart/scriptEditor/impl/scriptEditorNavigation.js'
  import {
    SCRIPT_SOURCE_STORE_KEY,
    type ScriptEditorPage,
    type ScriptTreeAction,
  } from '@vue-src/composables/chart/scriptEditor/types.js'
  import { useCanvasDrawingTemplates } from '@vue-src/composables/chart/useCanvasDrawingTemplates.js'
  import { useChartContextMenu } from '@vue-src/composables/chart/useChartContextMenu.js'
  import { useChartInteractionGate } from '@vue-src/composables/chart/useChartInteractionGate.js'
  import {
    chartScreenshotActions,
    useChartScreenshot,
  } from '@vue-src/composables/chart/useChartScreenshot.js'
  import { useChartState } from '@vue-src/composables/chart/useChartState.js'
  import { useChartTheme } from '@vue-src/composables/chart/useChartTheme.js'
  import { useComparisonSymbols } from '@vue-src/composables/chart/useComparisonSymbols.js'
  import { useControllerSignal } from '@vue-src/composables/chart/useControllerSignal.js'
  import {
    type ContextMenuSource,
    resolveContextMenuSource,
    useDrawingContextMenu,
  } from '@vue-src/composables/chart/useDrawingContextMenu.js'
  import { useDrawingManager } from '@vue-src/composables/chart/useDrawingManager.js'
  import { useEditingDrawingSettings } from '@vue-src/composables/chart/useEditingDrawingSettings.js'
  import { useIndicatorManager } from '@vue-src/composables/chart/useIndicatorManager.js'
  import { useInteractionBridge } from '@vue-src/composables/chart/useInteractionBridge.js'
  import { useKLineTooltip } from '@vue-src/composables/chart/useKLineTooltip.js'
  import { useLegendMoveMenu } from '@vue-src/composables/chart/useLegendMoveMenu.js'
  import { useLegendUi } from '@vue-src/composables/chart/useLegendUi.js'
  import { usePrimaryMultiChartSync } from '@vue-src/composables/chart/usePrimaryMultiChartSync.js'
  import { useRangeSelection } from '@vue-src/composables/chart/useRangeSelection.js'
  import { useScriptEditor } from '@vue-src/composables/chart/useScriptEditor.js'
  import { useScriptEditorWindow } from '@vue-src/composables/chart/useScriptEditorWindow.js'
  import {
    TIMEFRAME_VISIBILITY_ITEM,
    useTimeframeVisibilityMenu,
  } from '@vue-src/composables/chart/useTimeframeVisibilityMenu.js'
  import { createChartCommands } from '@vue-src/composables/commands/chartCommands.js'
  import {
    bindChartCommandScope,
    injectCommands,
    provideChartCommands,
    useRegisterCommands,
  } from '@vue-src/composables/commands/useCommands.js'
  import { tryUseAppRuntime } from '@vue-src/composables/runtime/useAppRuntime.js'
  import { switchChartSymbol } from '@vue-src/composables/symbol/chartSymbolSwitch.js'
  import { createInstrumentSearch } from '@vue-src/composables/symbol/createInstrumentSearch.js'
  import {
    fromSymbolInfo,
    type SymbolSpecSelection,
    symbolItemForSpec,
    toSymbolSpec,
  } from '@vue-src/composables/symbol/symbolSpec.js'
  import { symbolIdentityKey } from '@vue-src/composables/symbol/useSymbolSearch.js'
  import { useWatchlist } from '@vue-src/composables/watchlist/useWatchlist.js'
  import { useOrProvideLayoutMode } from '@vue-src/features/layout/index.js'
  import {
    createMultiChartGridState,
    MULTI_CHART_GRID_KEY,
  } from '@vue-src/features/multi-chart/multiChartGrid.js'
  import { topologyGridOf } from '@vue-src/features/multi-chart/topologyGlyph.js'

  // ── Props & Emits ──
  type ChartIndicatorConfig = {
    definitionId: string
    enabled: boolean
    params?: Record<string, unknown>
  }

  const props = withDefaults(
    defineProps<{
      /** 受控品种列表；传入时由组件同步到图表数据源。 */
      symbols?: ReadonlyArray<SymbolSpec>
      /**
       * 挂载时是否恢复布局归档里的活动布局，默认 `true`。
       * 多窗口 / 多标签各自持有配置的宿主必须传 `false`。
       */
      restoreLayout?: boolean
      /** 布局持久化身份；标签页传自身稳定 ID。 */
      layoutStorageId?: string
      /** 受控指标实例列表；传入时完整替换当前指标实例。 */
      indicators?: ReadonlyArray<ChartIndicatorConfig>

      /** 当前图表实例的市场交易时段覆盖 */
      /** 共享运行时；图表只消费，不创建也不释放。 */
      runtime: import('@363045841yyt/klinechart-core').MarketRuntime
      /** 由产品功能配置控制脚本入口；低层组件默认保留脚本能力。 */
      scriptsEnabled?: boolean

      yPaddingPx?: number
      minKWidth?: number
      maxKWidth?: number
      /** 右侧价格轴宽度 */
      rightAxisWidth?: number
      /** 左侧价格轴宽度（默认 0，不显示） */
      leftAxisWidth?: number
      /** 底部时间轴高度 */
      bottomAxisHeight?: number
      /** 价格标签额外宽度（用于显示涨跌幅，默认 60px） */
      priceLabelWidth?: number
      /**
       * 多图分屏副窗格的渲染后端；默认 canvas，避免多宫格并发挂载耗尽 WebGL 上下文。
       */
      secondaryRendererBackend?: import('@363045841yyt/klinechart-core').RendererBackend

      /** 缩放级别数量（默认 80） */
      zoomLevels?: number
      /** 初始缩放级别（1 ~ zoomLevels，默认居中） */
      initialZoomLevel?: number
      /** 时区，默认 Asia/Shanghai */
      timezone?: string

      /**
       * 图表设置。显式声明的 key 覆盖活动布局，其余设置由布局和默认值提供。
       */
      settings?: Partial<ChartSettings>

      /** Canvas 主图图例配置；默认由 Core 绘制，不进入 Vue 更新路径。 */
      legend?: LegendOptions
    }>(),
    {
      yPaddingPx: 20,
      scriptsEnabled: true,
      minKWidth: 1,
      maxKWidth: 200,
      rightAxisWidth: 0,
      bottomAxisHeight: 24,
      priceLabelWidth: 60,
      zoomLevels: 80,
      initialZoomLevel: 3,
      timezone: 'Asia/Shanghai',
      restoreLayout: true,
      secondaryRendererBackend: 'canvas',
    },
  )

  const marketDataContext = provideMarketDataContext(props.runtime.market)
  const appRuntime = tryUseAppRuntime()
  const aggregationSources = useMarketDataSourceCatalog(marketDataContext)
  const { enabledNames: enabledSourceNames, enabledNameSet: enabledSourceNameSet } =
    useAggregationSources(aggregationSources, marketDataContext)

  const emit = defineEmits<{
    (e: 'themeChange', theme: 'light' | 'dark'): void
    (e: 'kLineLevelChange', level: string): void
    (e: 'kLineAdjustChange', adjust: KLineAdjustment): void
    (e: 'controllerReady', controller: ChartController): void
  }>()

  // ── Slot Props Types ──

  /** kline-tooltip 插槽作用域。细指针且存在 hoveredKLine 时渲染，hoverData 一定不为 null。 */
  export interface KlineTooltipSlotProps {
    hoverData: import('@363045841yyt/klinechart-core/types/price').KLineData
    /** 当前品种代码；bar 不再重复携带，宿主从这里取。 */
    symbol: string
    hoveredIndex: number | null
    data: ReadonlyArray<import('@363045841yyt/klinechart-core/types/price').KLineData>
    upColor: string
    downColor: string
  }

  /**
   * legend 插槽作用域。
   * 存在 #legend 时替换主图默认 DOM 图例；字段与 core LegendTemplateContext 一致。
   */
  export type LegendSlotProps = LegendTemplateContext

  /**
   * 声明命名插槽作用域类型，供 Volar 在父组件模板中做 slot props 补全。
   * @remarks 仅类型契约，运行时仍用 useSlots() 判断插槽是否存在。
   */
  defineSlots<{
    /** 宿主管理行情连接与凭据；图表不持有密钥。 */
    'source-management'(): unknown
    'toolbar-start'(): unknown
    'toolbar-end'(): unknown
    'mobile-topbar-actions'(): unknown
    legend(props: LegendSlotProps): unknown
    'kline-tooltip'(props: KlineTooltipSlotProps): unknown
  }>()

  // ── Symbol / Comparison State ──

  const controller = shallowRef<ChartController | null>(null)
  const multiGrid = createMultiChartGridState(props.layoutStorageId ?? 'default')
  provide(MULTI_CHART_GRID_KEY, multiGrid)
  /** 宫格容器只从拓扑网格派生列/行，不再为每种拓扑写一段 CSS。 */
  const gridStyle = computed(() => {
    const grid = topologyGridOf(multiGrid.topology.value)
    return {
      gridTemplateColumns: `repeat(${grid.columns}, minmax(0, 1fr))`,
      gridTemplateRows: `repeat(${grid.rows}, minmax(0, 1fr))`,
    }
  })
  /** 主图跨行只在 `1+2` 这类拓扑里出现；其余拓扑返回空对象。 */
  const primaryGridStyle = computed(() => {
    const grid = topologyGridOf(multiGrid.topology.value)
    return grid.primaryRowSpan > 1 ? { gridRow: `span ${grid.primaryRowSpan}` } : {}
  })
  const chartState = useChartState(controller)
  const {
    data,
    dataLoading,
    dataError,
    zoomLevel,
    comparisonColorsMap,
    comparisonLoading,
    isRangeSelectMode,
  } = chartState
  const controllerSymbols = useControllerSignal(
    controller,
    (ctrl) => ctrl.symbols,
    () => [],
  )
  /** 主品种是否已选定；没有品种时导航按钮没有可操作对象。 */
  const hasPrimarySymbol = computed(() => controllerSymbols.value.length > 0)
  const layoutSaveError = useControllerSignal(
    controller,
    (ctrl) => ctrl.layoutSaveError,
    () => null,
  )

  const symbolCatalog = useControllerSignal(
    controller,
    (ctrl) => ctrl.symbolCatalog,
    () => [],
  )
  const comparisonSpecs = useControllerSignal(
    controller,
    (ctrl) => ctrl.comparisonSpecs,
    () => [],
  )
  const initialKLineLevel = props.symbols?.[0]?.period ?? KLinePeriod.Daily
  // Preference used only before a primary symbol exists; active adjustment is Core-owned.
  /** 把外部字符串收敛为受支持的复权方式；缺省使用不复权。 */
  function toKLineAdjustment(value: string | undefined): KLineAdjustment {
    return value !== undefined && isKLineAdjustment(value) ? value : KLineAdjustment.None
  }
  const initialAdjust = ref<KLineAdjustment>(toKLineAdjustment(props.symbols?.[0]?.adjust))
  const kLineAdjust = computed(() => {
    const adjust = controllerSymbols.value[0]?.adjust
    return adjust !== undefined && isKLineAdjustment(adjust) ? adjust : initialAdjust.value
  })
  const currentSymbol = computed(() => controllerSymbols.value[0]?.instrument.symbol ?? '选择商品')
  /** tooltip 使用的真实代码；没有品种时为空串，不显示占位文案。 */
  const currentSymbolCode = computed(() => controllerSymbols.value[0]?.instrument.symbol ?? '')
  const currentSymbolItem = computed(() => {
    const primary = controllerSymbols.value[0]
    return primary ? symbolItemForSpec(primary) : null
  })
  /** 范围预置挑周期时只能选当前源与品种共同支持的粒度。 */
  const supportedPeriods = computed<readonly KLinePeriod[]>(() => {
    const ctrl = controller.value
    const spec = controllerSymbols.value[0]
    if (ctrl === null || spec === undefined) return []
    // 读取 controllerSymbols 建立品种切换依赖；支持集合由数据源能力查询返回。
    return ctrl.supportedBarPeriods(spec)
  })
  // 本地反馈只记录“被拒绝的用户命令”；进行中的加载态由 Core 的 switching 与 dataLoading 派生。
  const symbolCommandError = ref<string | null>(null)
  const chartSwitching = useControllerSignal(
    controller,
    (ctrl) => ctrl.switching,
    () => false,
  )
  const symbolStatus = computed(() => {
    if (symbolCommandError.value) return 'error'
    if (chartSwitching.value || dataLoading.value) return 'loading'
    if (dataError.value) return 'error'
    return controller.value ? 'ready' : 'idle'
  })
  const symbolErrorMessage = computed(() => symbolCommandError.value ?? dataError.value)
  const symbolRetrying = computed(
    () => symbolStatus.value === 'loading' && Boolean(symbolErrorMessage.value),
  )
  const overlaySymbols = computed(() => comparisonSpecs.value.map((spec) => spec.instrument.id))
  const overlaySymbolItems = computed(() =>
    comparisonSpecs.value.map((spec) => symbolItemForSpec(spec)),
  )
  const symbolPool = computed(() => symbolCatalog.value.map(fromSymbolInfo))
  const { watchlistKeys, restoreWatchlist, addWatchlistItem } = useWatchlist()

  /** 分时入口统一校验：品种未声明分时能力或缺会话时写入错误态，返回是否允许进入。 */
  function ensureTimeShareSupported(): boolean {
    const item = currentSymbolItem.value
    if (item?.capabilities && (item.capabilities.timeShare !== true || !item.marketModelId)) {
      symbolCommandError.value = `暂不支持该品种分时（${item.exchange || item.symbol}）`
      return false
    }
    return true
  }

  /** 把周期写到指定 controller；主图与副窗格共用同一份 spec 替换逻辑。 */
  function applyPeriodToController(ctrl: ChartController | null, level: string): void {
    const current = ctrl?.symbols.peek()[0]
    if (!ctrl || !current) return
    ctrl.setPrimaryMarket({ ...current, period: level })
  }

  /** 只改主图；副窗格的周期联动统一走这里，避免再经焦点路由写回副窗格。 */
  function applyPrimaryPeriod(level: string): void {
    applyPeriodToController(controller.value, level)
  }

  /** 顶栏周期：周期联动开启时全部跟随主图，否则只作用于当前焦点窗格。 */
  function applyPeriod(level: string): void {
    if (multiGrid.sync.value.interval) {
      applyPrimaryPeriod(level)
      return
    }
    applyPeriodToController(resolveSymbolTargetController(), level)
  }

  const {
    primaryVisibleRange,
    secondaryDefaultPeriod,
    onSecondaryControllerReady,
    onSecondaryPeriodChange,
    onSecondaryCrosshairMove,
    resolveSymbolTargetController,
  } = usePrimaryMultiChartSync(controller, multiGrid, applyPrimaryPeriod)

  function onKLineLevelChange(level: string) {
    if (level === 'timeshare' && !ensureTimeShareSupported()) return
    // 新命令先撤销上一条被拒绝命令的反馈，避免错误态残留到下一种周期。
    symbolCommandError.value = null
    emit('kLineLevelChange', level)
    try {
      applyPeriod(level)
    } catch (error) {
      if (currentSymbolItem.value) {
        symbolCommandError.value = formatUnsupportedSymbolMessage(currentSymbolItem.value, error)
      }
    }
  }

  function onBackFromTimeShare() {
    const prevLevel = controller.value?.lastBarPeriod.peek()
    if (prevLevel) {
      onKLineLevelChange(prevLevel)
    }
  }

  function onKLineAdjustChange(adjust: KLineAdjustment) {
    if (!currentSymbolItem.value) initialAdjust.value = adjust
    emit('kLineAdjustChange', adjust)
    syncSymbolsToController(adjust)
  }

  function formatUnsupportedSymbolMessage(item: SymbolItem, error: unknown): string {
    const detail = error instanceof Error ? error.message : String(error)
    const marketModelId = item.marketModelId
    if (
      !marketModelId?.trim() ||
      /market is required|Market session is not registered/i.test(detail)
    ) {
      return `暂不支持该品种（${item.exchange || item.symbol}）`
    }
    return detail || '切换品种失败'
  }

  function onSymbolChange(item: SymbolItem) {
    const targetCtrl = resolveSymbolTargetController()
    if (!targetCtrl) return
    // 针对主图切换时保留同品种短路与顶栏加载态；针对独立副窗格切换直接下发到焦点窗格。
    if (targetCtrl !== controller.value) {
      void switchChartSymbol(targetCtrl, item, {
        period: targetCtrl.symbols.peek()[0]?.period ?? kLineLevel.value,
        adjust: kLineAdjust.value,
        bounds: props.symbols?.[0],
      }).catch((error: unknown) => {
        symbolCommandError.value = formatUnsupportedSymbolMessage(item, error)
      })
      return
    }
    if (
      currentSymbolItem.value &&
      symbolIdentityKey(item) === symbolIdentityKey(currentSymbolItem.value)
    ) {
      return
    }
    // 加载态由 Core 的 switching 派生；这里只清空并记录被拒绝的命令。
    symbolCommandError.value = null
    try {
      // 该 Promise 在首屏数据就绪时结算、数据失败不拒绝；失败原因由 Core 的 dataError 呈现。
      void switchChartSymbol(targetCtrl, item, {
        period: kLineLevel.value,
        adjust: kLineAdjust.value,
        bounds: props.symbols?.[0],
      })
    } catch (error) {
      symbolCommandError.value = formatUnsupportedSymbolMessage(item, error)
    }
  }

  const searchSymbols = createInstrumentSearch(marketDataContext, () => enabledSourceNames.value)

  /** 当前图表上下文：周期、复权与主品种日期边界。 */
  function currentSelection(adjust = kLineAdjust.value): SymbolSpecSelection {
    return { period: kLineLevel.value, adjust, bounds: props.symbols?.[0] }
  }

  function syncSymbolsToController(adjust = kLineAdjust.value) {
    if (!currentSymbolItem.value) return
    const ctrl = controller.value
    if (!ctrl) return
    // 主品种与对比集合解耦：分别写入，周期/复权变化时对比集合用最新周期重建。
    const selection = currentSelection(adjust)
    const comparisons = overlaySymbolItems.value.map((item) => toSymbolSpec(item, selection))
    ctrl.setPrimaryMarket(toSymbolSpec(currentSymbolItem.value, selection))
    ctrl.setComparisonSpecs(comparisons)
  }

  /** 品牌折线在图标坐标系中的紧包围盒，模板 viewBox 与画布绘制共用同一份数值。 */
  const brandMarkViewBox = `${BRAND_MARK_VIEWBOX.x} ${BRAND_MARK_VIEWBOX.y} ${BRAND_MARK_VIEWBOX.width} ${BRAND_MARK_VIEWBOX.height}`

  // ── DOM Template Refs ──
  const containerRef = ref<HTMLDivElement | null>(null)
  // 画布右键菜单的开关与指针锚点；面板只按这两个值渲染。
  const chartMenu = useMenuAnchor()
  // 选中放大镜的左下角周期 chip：菜单选项取自图元设置声明。
  const timeframeMenu = useMenuAnchor()
  const timeframeMenuGroups = shallowRef<DropMenuGroup[]>([])
  const timeframeDrawingId = shallowRef<string | null>(null)
  const canvasLayerRef = ref<HTMLDivElement | null>(null)
  const leftAxisLayerRef = ref<HTMLDivElement | null>(null)
  const chartMainRef = ref<HTMLDivElement | null>(null)
  const { isCapturing, screenshotMessage, captureScreenshot } = useChartScreenshot(
    chartMainRef,
    currentSymbol,
    computed(() => currentSymbolItem.value?.name ?? ''),
    () => controller.value,
  )
  const chartStageRef = ref<HTMLDivElement | null>(null)
  const chartWrapperRef = ref<HTMLDivElement | null>(null)
  const tooltipLayerRef = ref<HTMLDivElement | null>(null)
  const tooltipContentRef = ref<HTMLDivElement | null>(null)
  const indicatorSelectorRef = ref<InstanceType<typeof IndicatorSelector> | null>(null)
  const mobileTemplateRef = ref<InstanceType<typeof IndicatorTemplateMenu> | null>(null)
  const mobileCompareRef = ref<InstanceType<typeof CompareSymbolSelector> | null>(null)

  // ── Host shell capability ──
  // 浏览器与 Android 宿主适配器共享同一份全屏状态契约，组件不直接操作宿主 API。
  const hostShell = useOrProvideHostShell()
  const isFullscreen = hostShell.fullscreen
  const fullscreenSupported = hostShell.fullscreenSupported
  const navigation = useOrProvideNavigationService()
  // 独立挂载的图表为子树提供共享布局模式；工作台根已提供时直接复用。
  useOrProvideLayoutMode()
  const hasSharedSettings = hasSettingsHost()
  if (!hasSharedSettings) provideSettingsHost()

  /** 打开统一设置目标；无共享设置宿主时由当前图表提供设置壳。 */
  function openSettings(next?: SettingsTarget<SettingsPageId> | null): void {
    openSettingsInNavigation(navigation, next)
  }

  /** 当前层栈中是否存在指定种类的界面层。 */
  function hasLayer(kind: NavigationLayerKind): boolean {
    return navigation.layers.value.some((layer) => layer.kind === kind)
  }

  /** 命令面板当前开关从导航层栈派生。 */
  const commandPaletteOpen = computed(() => hasLayer('commandPalette'))

  /** 由命令面板事件同步命令面板层，非法状态显式忽略重复切换。 */
  function setCommandPaletteOpen(open: boolean): void {
    if (open === commandPaletteOpen.value) return
    if (open) navigation.push({ kind: 'commandPalette' })
    else if (hasLayer('commandPalette')) navigation.dismiss('commandPalette')
  }

  /** 切换命令面板；只通过统一导航动作打开或关闭。 */
  function toggleCommandPalette(): void {
    setCommandPaletteOpen(!commandPaletteOpen.value)
  }

  /** 从命令面板跳转快捷键设置：原位替换命令面板层后再压入详情页。 */
  function openShortcutSettingsFromPalette(): void {
    if (hasLayer('commandPalette')) navigation.replace({ kind: 'settings' })
    else if (!hasLayer('settings')) navigation.push({ kind: 'settings' })
    navigation.push({ kind: 'settings', target: { page: 'shortcuts' } })
  }
  /** 切换宿主持有的全屏状态；浏览器走 Fullscreen API，Android 走宿主消息桥。 */
  function handleToggleFullscreen(): void {
    hostShell.toggleFullscreen()
  }

  // ── Controller & Composable Wiring ──
  const { add: onAddOverlaySymbol, remove: onRemoveOverlaySymbol } = useComparisonSymbols({
    getController: () => controller.value,
    getPrimary: () =>
      currentSymbolItem.value ? toSymbolSpec(currentSymbolItem.value, currentSelection()) : null,
    toSpec: (item) => toSymbolSpec(item, currentSelection()),
    onError: (item, error) => {
      symbolCommandError.value = formatUnsupportedSymbolMessage(item, error)
    },
  })
  const chartMode = useControllerSignal(
    controller,
    (ctrl) => ctrl.chartMode,
    () => 'kline' as const,
  )
  const kLineLevel = computed(() => {
    if (chartMode.value === 'timeshare') return 'timeshare'
    return controllerSymbols.value[0]?.period ?? initialKLineLevel
  })
  /** 单日分时与五日分时共用同一个返回入口，只认运行时数据视图。 */
  const isTimeShareView = computed(() => isTimeShareDataView(chartMode.value))
  const isIntraday = computed(() => {
    const level = kLineLevel.value
    if (level === 'timeshare' || level === '5daytimeshare') return false
    return isIntradayKLinePeriod(level)
  })

  // 控制器就绪前使用显式设置与默认值，就绪后直接读取活动布局设置。
  const _initialResolved = normalizeSettings(props.settings)
  const _initialTheme: 'light' | 'dark' = (() => {
    const theme = _initialResolved.theme as string
    if (theme === 'auto') {
      return typeof window !== 'undefined' &&
        window.matchMedia('(prefers-color-scheme: dark)').matches
        ? 'dark'
        : 'light'
    }
    return theme as 'light' | 'dark'
  })()

  const { chartTheme, chartSettings, tooltipColors, themeCssVars, handleSettingsChange } =
    useChartTheme(controller, _initialTheme, _initialResolved)

  // 工作区宿主已提供全局外观所有者；独立图表在组合根把控制器设置接入同一契约。
  if (!inject(THEME_MODE, null)) {
    const themeMode = computed<ThemeMode>(() => {
      const value = chartSettings.value.theme
      if (!value) throw new Error('Normalized chart settings must declare theme mode')
      return value
    })
    provideThemeMode({
      mode: themeMode,
      setMode: (next) => handleSettingsChange({ ...chartSettings.value, theme: next }),
    })
  }

  const liveSettings = useControllerSignal(
    controller,
    (ctrl) => ctrl.settings,
    () => _initialResolved,
  )
  const kLineShape = computed(() => liveSettings.value.klineShape ?? 'candlestick')
  const volumeProfileMode = computed(() => liveSettings.value.volumeProfileMode ?? 'off')
  const footprintSupported = useControllerSignal(
    controller,
    (ctrl) => ctrl.footprintSupported,
    () => true,
  )
  // 品种缺少原始逐笔成交时足迹图无数据可聚合，入口置灰而不是在图上提示。
  const kLineShapeDisabled = computed<readonly string[]>(() =>
    footprintSupported.value ? [] : [FOOTPRINT_SHAPE],
  )
  function onKLineShapeChange(shape: NonNullable<ChartSettings['klineShape']>): void {
    handleSettingsChange({ ...liveSettings.value, klineShape: shape })
  }
  function onVolumeProfileModeChange(mode: NonNullable<ChartSettings['volumeProfileMode']>): void {
    handleSettingsChange({ ...liveSettings.value, volumeProfileMode: mode })
  }

  /** 批量股票弹窗开关从导航层栈派生。 */
  const batchStockOpen = computed(() => hasLayer('batchStock'))

  /** 打开批量股票弹窗。 */
  function openBatchStock(): void {
    if (!batchStockOpen.value) navigation.push({ kind: 'batchStock' })
  }

  /** 关闭批量股票弹窗。 */
  function closeBatchStock(): void {
    if (batchStockOpen.value) navigation.dismiss('batchStock')
  }

  /** 图元设置弹窗层；editingDrawingId 是它的唯一活动目标。 */
  const drawingSettingsLayer = computed(() => {
    for (let index = navigation.layers.value.length - 1; index >= 0; index -= 1) {
      const layer = navigation.layers.value[index]
      if (layer?.kind === 'drawingSettings') return layer
    }
    return undefined
  })
  const editingDrawingId = computed(() => drawingSettingsLayer.value?.drawingId ?? null)
  const showDrawingSettingsDialog = computed(() => drawingSettingsLayer.value !== undefined)
  const batchSymbols = ref<string[]>([])

  const drawingToolId = useControllerSignal<DrawingToolId>(
    controller,
    (ctrl) => ctrl.drawingTool,
    () => CURSOR_DRAWING_TOOL_ID,
  )
  const drawingToolbar = useControllerSignal<DrawingToolbarSnapshot>(
    controller,
    (ctrl) => ctrl.drawingToolbar,
    () => DEFAULT_DRAWING_TOOLBAR,
  )
  const canUndoDrawing = useControllerSignal(
    controller,
    (ctrl) => ctrl.canUndoDrawing,
    () => false,
  )
  const canRedoDrawing = useControllerSignal(
    controller,
    (ctrl) => ctrl.canRedoDrawing,
    () => false,
  )

  // ── Commands ──
  // 撤销/重做走命令层；快捷键只作用于获得焦点的图表根元素。
  // 命令表由共同父级提供时直接复用，独立挂载的图表自己创建一份。
  const commands = injectCommands() ?? provideChartCommands()
  bindChartCommandScope(commands, chartWrapperRef)
  useRegisterCommands(commands, () =>
    createChartCommands({
      controller: () => controller.value,
      openPalette: toggleCommandPalette,
      toggleFullscreen: handleToggleFullscreen,
      fullscreenSupported: () => fullscreenSupported.value,
      openSettings: () => openSettings({ page: 'main' }),
      screenshot: (action) => void captureScreenshot(action),
    }),
  )
  // 右键菜单与导航按钮共用命令注册表；价格快照在每次打开时刷新。
  const {
    dialog: priceAlertDialog,
    projected: alertLines,
    canCreate: canCreateAlert,
    create: createAlert,
    disable: disableAlert,
    beginDrag: beginAlertDrag,
    moveDrag: moveAlertDrag,
    endDrag: endAlertDrag,
    editor: alertEditor,
    openEditor: openAlertEditor,
    closeEditor: closeAlertEditor,
  } = useChartAlerts(
    controller,
    () => (isTimeShareView.value ? undefined : controllerSymbols.value[0]),
    () => (appRuntime ? appRuntime.alerts.value : null),
    props.runtime.definitions,
    () => controller.value?.data.peek().at(-1),
  )
  const {
    groups: chartContextMenuGroups,
    captureCrosshair: captureContextMenuPrice,
    select: selectChartContextMenuItem,
  } = useChartContextMenu({ controller, commands, canCreateAlert, createAlert })
  // 图元菜单只消费打开瞬间的目标快照，动作按快照 ids 提交。
  /** 周期可见性规则以当前 K 线周期为参考；分时视图不适用。 */
  const visibilityPeriod = computed(() => (isTimeShareView.value ? null : kLineLevel.value))
  const indicatorVisibilityMenu = useTimeframeVisibilityMenu()
  const {
    groups: drawingContextMenuGroups,
    capture: captureDrawingContextMenu,
    select: selectDrawingContextMenuItem,
  } = useDrawingContextMenu({
    controller,
    commands,
    currentPeriod: visibilityPeriod,
  })
  // 右键来源在打开瞬间确定；一个面板按来源切换菜单项，不并存两个菜单实例。
  const contextMenuSource = shallowRef<ContextMenuSource | { kind: 'indicator' }>({ kind: 'chart' })
  const contextMenuGroups = computed(() => {
    switch (contextMenuSource.value.kind) {
      case 'drawing':
        return drawingContextMenuGroups.value
      case 'indicator': {
        const item = indicatorVisibilityMenu.submenu.value
        return item ? [{ id: 'visibility', label: '', items: [item] }] : []
      }
      case 'chart':
        return chartContextMenuGroups.value
    }
  })
  // 图例「移动指标」菜单：Core 投影目标列表，菜单外观复用 DropMenu。
  const {
    groups: legendMoveMenuGroups,
    open: legendMoveMenuOpen,
    origin: legendMoveMenuOrigin,
    offset: legendMoveMenuOffset,
    show: showLegendMoveMenu,
    select: selectLegendMoveMenu,
    onUpdateOpen: onLegendMoveMenuUpdateOpen,
  } = useLegendMoveMenu(controller)
  // 图例菜单以模型给出的坐标作为锚点，与画布右键菜单共用同一套受控面板。
  const legendMoveMenuAnchor = computed<MenuAnchor | null>(() =>
    legendMoveMenuOrigin.value === null ? null : { kind: 'point', ...legendMoveMenuOrigin.value },
  )
  const {
    activeIndicators,
    indicatorParams,
    addSubPane,
    removeSubPane,
    clearAllSubPanes,
    clearAllIndicators,
    switchSubIndicator,
    handleIndicatorToggle,
    handleUpdateParams,
  } = useIndicatorManager(controller, props.runtime.definitions)

  const paneAxisItems = useControllerSignal(
    controller,
    (ctrl) => ctrl.paneGeometry,
    () => [],
  )
  /** 轴带、轴宿主宽度与时间轴高度统一消费 Core 的完整轴布局快照。 */
  const axisLayout = useControllerSignal(
    controller,
    (ctrl) => ctrl.axisLayout,
    () => createEmptyChartAxisLayout(props.bottomAxisHeight),
  )
  const leftAxisBands = computed(() => axisLayout.value.bands.filter((band) => band.side === 'left'))
  const rightAxisBands = computed(() =>
    axisLayout.value.bands.filter((band) => band.side === 'right'),
  )
  const axisHostWidth = computed(() => axisLayout.value.rightWidth)
  const leftAxisHostWidth = computed(() => axisLayout.value.leftWidth)
  const timeAxisHeight = computed(() => axisLayout.value.timeAxisHeight)

  /** 轴带悬停由 Core 统一发布；快捷按钮只显示指针所在的那一条轴列。 */
  const hoveredAxisId = useControllerSignal(
    controller,
    (ctrl) => ctrl.hoveredAxisId,
    () => null,
  )

  const scriptSourceStore = inject(SCRIPT_SOURCE_STORE_KEY, undefined)
  /** 脚本编辑器是否打开及当前页面阶段完全由统一导航层栈派生。 */
  const scriptEditorLayer = computed(() => scriptEditorLayerOf(navigation.layers.value))
  const scriptEditorOpen = computed(() => scriptEditorLayer.value !== undefined)
  const scriptEditorPage = computed<ScriptEditorPage>(() =>
    scriptEditorPageOf(navigation.layers.value),
  )
  const scriptEditorSession = useScriptEditor(scriptSourceStore, controller)
  /**
   * 脚本服务由宿主异步初始化，就绪前不暴露编辑器与脚本目录。
   * 提前打开只会得到没有模板、也无法运行的草稿，且用户看不出原因。
   */
  const scriptsAvailable = computed(() => props.scriptsEnabled && scriptEditorSession.ready.value)
  const {
    source: scriptEditorSource,
    trusted: scriptEditorTrusted,
    error: scriptEditorError,
    executionError: scriptEditorExecutionError,
    treeError: scriptEditorTreeError,
    logs: scriptEditorLogs,
    clearOutput: clearScriptEditorOutput,
    saved: scriptEditorSaved,
    identity: scriptEditorIdentity,
    saving: scriptEditorSaving,
    createCopy: createScriptCopy,
    save: saveScriptEditor,
  } = scriptEditorSession

  const { supported: scriptEditorWindowSupported, open: detachScriptEditorWindow } =
    useScriptEditorWindow(scriptEditorSession, chartWrapperRef, chartTheme, navigation)

  const scriptEditorTitle = computed(() =>
    scriptEditorSession.name.value ? `编辑脚本 · ${scriptEditorSession.name.value}` : '新建脚本',
  )

  /** 打开文档并进入编辑详情页；compact 可通过返回回到文件列表。 */
  function openScriptEditor(definitionId: string): void {
    if (scriptEditorSaving.value) return
    scriptEditorSession.openFor(definitionId)
    openScriptEditorInNavigation(navigation, { page: 'editor' })
  }

  /** 选中标签后进入编辑详情页；compact 文件列表中的已打开草稿也走同一入口。 */
  function onScriptEditorSelectTab(id: string): void {
    if (scriptEditorSaving.value) return
    scriptEditorSession.selectTab(id)
    if (scriptEditorPage.value === 'files') {
      openScriptEditorInNavigation(navigation, { page: 'editor' })
    }
  }

  /** 新建草稿并进入编辑详情页。 */
  function openBlankScriptEditor(
    kind?: 'indicator' | 'alert' | 'library',
    folder?: string,
  ): void {
    if (scriptEditorSaving.value) return
    scriptEditorSession.openBlank(kind, folder)
    openScriptEditorInNavigation(navigation, { page: 'editor' })
  }

  /** 编辑器弹窗关闭请求统一落到导航 dismiss，覆盖整组编辑器层。 */
  function onScriptEditorOpenChange(open: boolean): void {
    if (open) {
      openScriptEditorInNavigation(navigation)
      return
    }
    dismissScriptEditor(navigation)
  }

  /** compact 编辑页返回文件列表；没有详情层时忽略。 */
  function onScriptEditorBack(): void {
    backToScriptFiles(navigation)
  }

  /** 文件树操作中会激活文档的动作同步进入编辑详情页。 */
  function onScriptEditorTreeAction(action: ScriptTreeAction): void {
    const opensEditor = action.type === 'create-file' || action.type === 'copy-file'
    if (opensEditor && (scriptEditorSaving.value || scriptEditorSession.executing.value !== null)) {
      return
    }
    void scriptEditorSession.applyTreeAction(action)
    if (opensEditor) openScriptEditorInNavigation(navigation, { page: 'editor' })
  }

  // 关闭最后一个文档标签后不在 compact 编辑页留下空白页面。
  watch(
    () => scriptEditorSession.activeTabId.value,
    (tabId) => {
      if (tabId !== null) return
      if (scriptEditorLayerOf(navigation.layers.value)?.target) navigation.pop()
    },
  )

  /** 把编辑器搬进独立窗口；打开失败时提示用户，不静默丢弃。 */
  function openScriptEditorWindow(): void {
    void detachScriptEditorWindow(scriptEditorTitle.value).catch((error: unknown) => {
      toast.show({
        message: error instanceof Error ? error.message : String(error),
        tone: 'danger',
      })
    })
  }

  const {
    replacementId: replacementPaneId,
    replacementRole,
    replaceLegend,
  } = useLegendUi(controller, canvasLayerRef, {
    openSelector: () => indicatorSelectorRef.value?.openMenu(),
    openIndicatorSettings: (instanceId) =>
      indicatorSelectorRef.value?.openInstanceSettings(instanceId, visibilityPeriod.value),
    openScriptEditor: (definitionId) => openScriptEditor(definitionId),
    openMoveMenu: (request) => showLegendMoveMenu(request),
    openMoreMenu: ({ id, anchor }) => {
      const chart = controller.value
      const period = visibilityPeriod.value
      const entry = chart?.legend.get(id)
      if (!chart || period === null || entry?.kind !== 'indicator') return
      indicatorVisibilityMenu.capture(
        period,
        [entry.timeframeVisibility],
        (timeframeVisibility) => {
          if (controller.value !== chart || !chart.legend.update(id, { timeframeVisibility }))
            return
          const updated = chart.legend.get(id)
          if (updated?.kind === 'indicator') return [updated.timeframeVisibility]
        },
      )
      contextMenuSource.value = { kind: 'indicator' }
      chartMenu.anchor.value = {
        kind: 'point',
        x: anchor.left,
        y: anchor.top,
        width: anchor.width,
        height: anchor.height,
      }
      chartMenu.open.value = true
    },
  })

  const {
    drawingController,
    magnetMode,
    setMagnetMode,
    continuousDrawing,
    setContinuousDrawing,
    selectedDrawingIds,
    selectedDrawings,
    selectedDrawingStyleKeys,
    drawings,
    handleSelectTool: handleDrawingToolSelect,
    onUpdateDrawingStyle,
    updateDrawingLabel,
    onDeleteDrawing,
    onToggleDrawingLock,
    onHideSelectedDrawings,
    onCopyDrawings,
    onCloneDrawings,
    onSetAllDrawingsVisible,
    globalDrawingLock,
    onSetGlobalDrawingLock,
    setupDrawing,
  } = useDrawingManager(controller)
  /** 图表交互门：视口拖拽、锚点/图元拖拽、绘图或区间选择期间，底部 hover 浮层统一退出命中。 */
  const { busy: chartInteractionBusy, drawingPointerActive } = useChartInteractionGate({
    controller,
    drawingController,
    drawingToolId,
    rangeSelectMode: isRangeSelectMode,
  })
  const {
    names: canvasTemplateNames,
    canUse: canUseCanvasTemplates,
    showSave: showCanvasTemplateSave,
    busy: canvasTemplateBusy,
    error: canvasTemplateError,
    savedName: canvasTemplateSavedName,
    reload: reloadCanvasTemplates,
    apply: applyCanvasTemplate,
    remove: deleteCanvasTemplate,
    openSave: openCanvasTemplateSave,
    save: saveCanvasTemplate,
    saveExisting: saveCanvasTemplateExisting,
  } = useCanvasDrawingTemplates(selectedDrawings, onApplyDrawingSettings)
  const editingDrawing = computed(
    () => drawings.value.find((drawing) => drawing.id === editingDrawingId.value) ?? null,
  )
  /** 图元设置由控制器返回：周期选项按数据源能力收窄，轴变化由 Core 设置来源驱动重读。 */
  const editingDrawingSettings = useEditingDrawingSettings(controller, editingDrawing)

  /** 所有图元设置走同一个 patch 入口；样式、参数、文本、坐标不再分路。 */
  function onApplyDrawingSettings(patch: SettingsPatch) {
    const ids = selectedDrawingIds.value
    if (ids.length === 0) return
    controller.value?.applyDrawingSettings(ids, patch)
  }

  /** 设置弹窗的每次编辑先实时写 Core，取消时由 History 恢复快照。 */
  function onPreviewEditingDrawingSettings(patch: SettingsPatch) {
    const drawing = editingDrawing.value
    if (!drawing) return
    controller.value?.previewDrawingSettings([drawing.id], patch)
  }
  /** 关闭图元设置弹窗并从导航层栈移除，关闭后不再持有图元或订阅设置来源。 */
  function closeDrawingSettings(): void {
    if (drawingSettingsLayer.value) navigation.dismiss('drawingSettings')
  }
  function onConfirmEditingDrawingSettings() {
    controller.value?.commitDrawingSettingsPreview()
    closeDrawingSettings()
  }
  function onCancelEditingDrawingSettings() {
    controller.value?.cancelDrawingSettingsPreview()
    closeDrawingSettings()
  }
  function openDrawingSettings(drawingId: string) {
    const ctrl = controller.value
    if (!ctrl || !drawings.value.some((drawing) => drawing.id === drawingId)) return
    if (ctrl.isDrawingSettingsPreviewing()) ctrl.cancelDrawingSettingsPreview()
    ctrl.beginDrawingSettingsPreview()
    if (drawingSettingsLayer.value) {
      navigation.replace({ kind: 'drawingSettings', drawingId })
    } else {
      navigation.push({ kind: 'drawingSettings', drawingId })
    }
  }

  watch(editingDrawing, (drawing) => {
    if (drawing === null && drawingSettingsLayer.value) {
      controller.value?.cancelDrawingSettingsPreview()
      navigation.dismiss('drawingSettings')
    }
  })
  const lineLabelTarget = shallowRef<DrawingLineLabelTarget | null>(null)
  const lineLabelInput = ref<HTMLInputElement | null>(null)
  const lineLabelDraft = ref('')
  const lineLabelPosition = ref<'start' | 'center' | 'end'>('center')
  const isEditingLineLabel = ref(false)

  /**
   * 命中框按被命中标签的绘制参数摆放：锚点贴文本块的对应边（基线定纵向、对齐定横向），
   * 并以同一锚点旋转，保证输入框与画布文字重合。
   */
  const lineLabelEditorStyle = computed(() => {
    const target = lineLabelTarget.value
    if (!target) return undefined
    const translateX = target.align === 'left' ? '0' : target.align === 'right' ? '-100%' : '-50%'
    const translateY =
      target.baseline === 'top' ? '0' : target.baseline === 'bottom' ? '-100%' : '-50%'
    const originX = target.align === 'left' ? 'left' : target.align === 'right' ? 'right' : 'center'
    const originY =
      target.baseline === 'top' ? 'top' : target.baseline === 'bottom' ? 'bottom' : 'center'
    return {
      left: `${target.x}px`,
      top: `${target.y}px`,
      transform: `translate(${translateX}, ${translateY}) rotate(${target.rotation}rad)`,
      transformOrigin: `${originX} ${originY}`,
      fontSize: `${target.fontSize}px`,
      textAlign: target.align,
    }
  })

  /** 打开命中线段标签的就地文本编辑器。 */
  function openLineLabelEditor(): void {
    if (!lineLabelTarget.value || isEditingLineLabel.value) return
    lineLabelDraft.value = lineLabelTarget.value.text
    lineLabelPosition.value = lineLabelTarget.value.position
    isEditingLineLabel.value = true
    void nextTick(() => lineLabelInput.value?.focus())
  }

  /** 结束就地编辑并立即收起命中框；再次悬停时才会重新显示提示。 */
  function closeLineLabelEditor(): void {
    isEditingLineLabel.value = false
    lineLabelTarget.value = null
  }

  /** 提交当前线段文本，并收起编辑器。 */
  function saveLineLabel(): void {
    const target = lineLabelTarget.value
    if (!target || !isEditingLineLabel.value) return
    updateDrawingLabel(
      target.drawingId,
      target.target,
      lineLabelDraft.value,
      lineLabelPosition.value,
    )
    closeLineLabelEditor()
  }

  /** 放弃当前文本草稿，不修改绘图模型。 */
  function cancelLineLabelEditor(): void {
    closeLineLabelEditor()
  }

  /** 在不转移输入焦点的情况下切换线段文字位置。 */
  function setLineLabelPosition(position: 'start' | 'center' | 'end'): void {
    lineLabelPosition.value = position
  }

  const {
    rangeSelection,
    customStartDate,
    customEndDate,
    rangeSelectionReady,
    rangeSelectionCount,
    rangeSelectionReturnRate,
    rangeSelectionStartLabel,
    rangeSelectionEndLabel,
    rangeSelectionOverlayStyle,
    clearRangeSelection,
    handleRangePointerDown,
    handleRangePointerMove,
    handleRangePointerUp,
    exportRangeToCsv,
    exportingProgress,
    onEdgePointerDown,
    onEdgePointerMove,
    onEdgePointerUp,
  } = useRangeSelection({
    controller,
    isRangeSelectMode,
    containerRef,
    data,
    batchSymbols,
  })

  // ── No-op Render Trigger (exposed) ──
  function scheduleRender() {
    /* Controller auto-renders on state changes */
  }

  // ── 高频交互 Overlay ──
  /** 绘图拖拽按下瞬间的光标；非空表示正处于图元拖拽会话，期间光标不随 pointermove 变化。 */
  let drawingDragCursor: string | null = null

  // 交互快照 → 舞台 DOM 副作用与只读 Vue 视图；订阅由作用域统一释放。
  const { externalState: externalInteractionState } = useInteractionBridge({
    controller,
    stageRef: chartStageRef,
    containerRef,
    hasExternalSlot: hasKLineTooltipSlot,
    getDragCursor: () => drawingDragCursor,
  })

  /** 主图图例模板上下文（#legend slot 消费） */
  const hasLegendSlot = ref(!!slots.legend)
  const legendContext = useControllerSignal<LegendTemplateContext | null>(
    controller,
    (ctrl) => (hasLegendSlot.value ? ctrl.legend.context : undefined),
    () => null,
  )

  onBeforeUpdate(() => {
    hasLegendSlot.value = !!slots.legend
    hasKLineTooltipSlot.value = !!slots['kline-tooltip']
  })

  const legendOverlayStyle = computed(() => {
    const ctx = legendContext.value
    if (!ctx) return undefined
    return {
      left: `${ctx.layout.x}px`,
      top: `${ctx.layout.y}px`,
    }
  })

  function applyLegendRenderMode(ctrl: ChartController | null, external: boolean): void {
    if (!ctrl) return
    ctrl.updateOptionsFacade({
      legend: {
        visible: !external && props.legend?.visible !== false,
      },
    })
  }

  watch(
    hasLegendSlot,
    (external) => {
      applyLegendRenderMode(controller.value, external)
    },
    { immediate: false },
  )

  watch(
    () => props.legend,
    () => applyLegendRenderMode(controller.value, hasLegendSlot.value),
    { deep: true },
  )

  const paneSeparatorLines = computed(() =>
    paneAxisItems.value.slice(0, -1).map((pane) => ({
      id: pane.id,
      top: pane.top + pane.height,
    })),
  )
  const deviceEnvironment = useDeviceEnvironment()
  const isCoarsePointer = computed(() => deviceEnvironment.value.isCoarsePointer)
  const mobileMenuVisible = computed(() => deviceEnvironment.value.deviceType !== 'desktop')
  const hiddenDrawingTools = computed<readonly string[]>(() =>
    isTimeShareView.value ? ['magnifier'] : [],
  )
  const allDrawingsHidden = computed(
    () => drawings.value.length > 0 && drawings.value.every((drawing) => !drawing.visible),
  )
  const periodSheetOpen = computed(() => hasLayer('periodSheet'))
  const layoutSheetOpen = computed(() => hasLayer('layoutSheet'))
  const mobileSupportedLevels = computed(() =>
    resolveSupportedKLineLevels(currentSymbolItem.value),
  )
  const mobileSupportedAdjustments = computed(() =>
    resolveSupportedKLineAdjustments(currentSymbolItem.value),
  )
  const periodLabel = computed(() => formatKLineLevelLabel(kLineLevel.value))

  const mobileMenus = computed<MobileMenus>(() =>
    buildMobileMenus({
      scriptsEnabled: props.scriptsEnabled,
      scriptsAvailable: scriptsAvailable.value,
      timeShare: isTimeShareView.value,
      activeIndicatorCount: activeIndicators.value.length,
      drawingToolId: drawingToolId.value,
      rangeSelectMode: isRangeSelectMode.value,
      magnetMode: magnetMode.value,
      continuousDrawing: continuousDrawing.value,
      drawingCount: drawings.value.length,
      globalDrawingLock: globalDrawingLock.value,
      allDrawingsHidden: allDrawingsHidden.value,
      canUndo: canUndoDrawing.value,
      canRedo: canRedoDrawing.value,
      capturing: isCapturing.value,
      fullscreen: isFullscreen.value,
      fullscreenSupported: fullscreenSupported.value,
      comparisonCount: overlaySymbolItems.value.length,
      hiddenDrawingTools: hiddenDrawingTools.value,
      kLineShape: kLineShape.value,
      volumeProfileMode: volumeProfileMode.value,
      kLineShapeDisabled: kLineShapeDisabled.value,
    }),
  )

  /** 收起移动菜单层；不存在时显式忽略重复关闭。 */
  function closeMobileMenu(): void {
    if (hasLayer('mobileMenu')) navigation.dismiss('mobileMenu')
  }

  /** 打开/收起移动端周期面板；只在统一导航层栈中维护开关。 */
  function togglePeriodSheet(): void {
    if (periodSheetOpen.value) {
      navigation.dismiss('periodSheet')
      return
    }
    navigation.push({ kind: 'periodSheet' })
  }

  /** 关闭移动端周期面板。 */
  function closePeriodSheet(): void {
    if (hasLayer('periodSheet')) navigation.dismiss('periodSheet')
  }

  /** 周期面板开关回调；外部点击/返回关闭时同步移除导航层。 */
  function onPeriodSheetOpenChange(open: boolean): void {
    if (!open) closePeriodSheet()
  }

  /** 周期选项变更；面板自身随后发出关闭事件。 */
  function onPeriodLevelSelect(level: KLineLevel): void {
    onKLineLevelChange(level)
  }

  /** 复权选项变更；面板自身随后发出关闭事件。 */
  function onPeriodAdjustSelect(adjust: KLineAdjustment): void {
    onKLineAdjustChange(adjust)
  }

  /** 关闭移动端同屏布局面板。 */
  function closeLayoutSheet(): void {
    if (hasLayer('layoutSheet')) navigation.dismiss('layoutSheet')
  }

  /** 布局面板开关回调；外部点击/返回关闭时同步移除导航层。 */
  function onLayoutSheetOpenChange(open: boolean): void {
    if (!open) closeLayoutSheet()
  }

  /** 从底部设置入口进入设置；菜单已打开时原位替换，避免返回时重新露出菜单。 */
  function openSettingsFromMobileDock(): void {
    if (hasLayer('mobileMenu')) {
      navigation.replace({ kind: 'settings' })
      return
    }
    openSettings()
  }

  /**
   * 移动端底部菜单动作分发。
   *
   * 直接操作的图表动作先收起菜单再执行；会打开新导航层的动作原位替换菜单层，
   * 避免 Android 返回键把用户带回已经选完的菜单。
   */
  function handleMobileMenuSelect(menu: MobileMenuId, itemId: string): void {
    if (menu === 'indicators') {
      if (itemId === MOBILE_MENU_ACTION.INDICATOR_SELECT) {
        closeMobileMenu()
        indicatorSelectorRef.value?.openMenu()
        return
      }
      if (itemId === MOBILE_MENU_ACTION.INDICATOR_TEMPLATE) {
        closeMobileMenu()
        mobileTemplateRef.value?.open()
        return
      }
      if (itemId === MOBILE_MENU_ACTION.SCRIPT_EDITOR) {
        scriptEditorSession.refreshDocuments()
        if (hasLayer('mobileMenu')) navigation.replace({ kind: 'scriptEditor' })
        else openScriptEditorInNavigation(navigation)
        return
      }
      if (itemId === MOBILE_MENU_ACTION.INDICATOR_CLEAR) {
        closeMobileMenu()
        clearAllIndicators()
      }
      return
    }

    if (menu === 'drawings') {
      if (itemId.startsWith(MOBILE_MENU_ACTION.DRAWING_TOOL_PREFIX)) {
        const toolId = itemId.slice(MOBILE_MENU_ACTION.DRAWING_TOOL_PREFIX.length)
        closeMobileMenu()
        if (isMobileDrawingToolId(toolId)) handleSelectTool(toolId)
        return
      }
      if (itemId.startsWith(MOBILE_MENU_ACTION.MAGNET_PREFIX)) {
        const mode = itemId.slice(MOBILE_MENU_ACTION.MAGNET_PREFIX.length)
        closeMobileMenu()
        if (mode === MagnetMode.Strong || mode === MagnetMode.Weak || mode === MagnetMode.Off) {
          setMagnetMode(mode)
        }
        return
      }
      closeMobileMenu()
      if (itemId === MOBILE_MENU_ACTION.CONTINUOUS) {
        setContinuousDrawing(!continuousDrawing.value)
        return
      }
      if (itemId === MOBILE_MENU_ACTION.GLOBAL_LOCK) {
        onSetGlobalDrawingLock(!globalDrawingLock.value)
        return
      }
      if (itemId === MOBILE_MENU_ACTION.ALL_VISIBILITY) {
        onSetAllDrawingsVisible(allDrawingsHidden.value)
        return
      }
      if (itemId === MOBILE_MENU_ACTION.CLEAR_DRAWINGS) controller.value?.clearDrawings()
      return
    }

    if (itemId === MOBILE_MENU_ACTION.COMPARE) {
      closeMobileMenu()
      mobileCompareRef.value?.open()
      return
    }
    if (itemId === MOBILE_MENU_ACTION.LAYOUT) {
      if (hasLayer('mobileMenu')) navigation.replace({ kind: 'layoutSheet' })
      else navigation.push({ kind: 'layoutSheet' })
      return
    }
    if (itemId.startsWith(MOBILE_MENU_ACTION.SHAPE_PREFIX)) {
      const shape = itemId.slice(MOBILE_MENU_ACTION.SHAPE_PREFIX.length)
      closeMobileMenu()
      if (isMobileKLineShapeValue(shape)) onKLineShapeChange(shape)
      return
    }
    if (itemId.startsWith(MOBILE_MENU_ACTION.PROFILE_PREFIX)) {
      const mode = itemId.slice(MOBILE_MENU_ACTION.PROFILE_PREFIX.length)
      closeMobileMenu()
      if (isMobileVolumeProfileValue(mode)) onVolumeProfileModeChange(mode)
      return
    }
    if (itemId === MOBILE_MENU_ACTION.FOOTPRINT) {
      if (hasLayer('mobileMenu')) {
        navigation.replace({ kind: 'settings' })
        navigation.push({ kind: 'settings', target: { page: 'footprint' } })
      } else {
        openSettings({ page: 'footprint' })
      }
      return
    }
    if (itemId === MOBILE_MENU_ACTION.COMMAND_PALETTE) {
      if (hasLayer('mobileMenu')) navigation.replace({ kind: 'commandPalette' })
      else toggleCommandPalette()
      return
    }
    closeMobileMenu()
    if (itemId === MOBILE_MENU_ACTION.UNDO) {
      controller.value?.undoDrawing()
      return
    }
    if (itemId === MOBILE_MENU_ACTION.REDO) {
      controller.value?.redoDrawing()
      return
    }
    if (itemId === MOBILE_MENU_ACTION.SCREENSHOT_DOWNLOAD) {
      void captureScreenshot(chartScreenshotActions.download)
      return
    }
    if (itemId === MOBILE_MENU_ACTION.SCREENSHOT_COPY) {
      void captureScreenshot(chartScreenshotActions.copy)
      return
    }
    if (itemId === MOBILE_MENU_ACTION.FULLSCREEN) handleToggleFullscreen()
  }

  watch(mobileMenuVisible, (visible) => {
    if (!visible) closeMobileMenu()
  })

  /** 数据浮层是否启用；设置为“不显示”时隐藏内置与外部 tooltip */
  const isTooltipEnabled = computed(
    () => chartSettings.value.tooltipPosition !== TOOLTIP_POSITION_NONE,
  )

  /** adaptive 模式下 tooltip 可拖拽（内置与 #kline-tooltip 共用） */
  const isTooltipDraggable = computed(() => chartSettings.value.tooltipPosition === 'adaptive')

  // 默认 tooltip 直接订阅 kernel，绕过 Vue VNode；内容由 composable 直写 DOM 维护
  const {
    dragPos,
    getLayerOffset,
    onPointerDown: onTooltipPointerDown,
    onDoubleClick: onTooltipDblClick,
  } = useKLineTooltip({
    controller,
    contentRef: tooltipContentRef,
    containerRef,
    colors: tooltipColors,
    hasExternalSlot: hasKLineTooltipSlot,
    isCoarsePointer,
    isIntraday: () => isIntraday.value,
    timezone: () => props.timezone,
    symbol: () => currentSymbolCode.value,
    isDraggable: () => isTooltipDraggable.value,
    isEnabled: () => isTooltipEnabled.value,
  })

  const externalHoveredKLine = computed(() => {
    const idx = externalInteractionState.value.hoveredIndex
    if (typeof idx !== 'number') return null
    void data.value
    const items = data.value
    if (items && idx >= 0 && idx < items.length) {
      return items[idx]
    }
    return null
  })
  const showExternalKLineTooltip = computed(
    () => externalHoveredKLine.value !== null && !isCoarsePointer.value && isTooltipEnabled.value,
  )
  const externalKLineTooltipStyle = computed(() => {
    const position = dragPos.value ?? externalInteractionState.value.tooltipPos
    const offset = getLayerOffset()
    return {
      left: `${position.x + offset.x}px`,
      top: `${position.y + offset.y}px`,
      position: 'absolute' as const,
      pointerEvents: (isTooltipDraggable.value ? 'auto' : 'none') as 'auto' | 'none',
      zIndex: 10,
    }
  })

  const chartData = computed(() => {
    void data.value
    return data.value
  })

  // ── Pointer Event Handlers ──
  function onToggleIndicator() {
    indicatorSelectorRef.value?.toggleMenu()
  }

  function onBatchApply(codes: string[]) {
    batchSymbols.value = codes
  }

  function handleSelectTool(toolId: ToolbarToolId) {
    if (toolId === RANGE_SELECT_UI_TOOL_ID) {
      isRangeSelectMode.value = true
      controller.value?.setDrawingToolId(CURSOR_DRAWING_TOOL_ID)
      controller.value?.setSelectedDrawingIds([])
      return
    }

    isRangeSelectMode.value = false
    clearRangeSelection()
    handleDrawingToolSelect(toolId)
  }

  // DOM 接线由 Core bindChartInput 统一负责；这里只提供画线、区间选择拦截与宿主侧状态。
  let disposeChartInput: (() => void) | null = null

  const chartInputHooks: ChartInputHooks = {
    beforePointer(e) {
      switch (e.type) {
        case 'pointerdown':
          if (e.target instanceof HTMLCanvasElement) {
            containerRef.value?.focus({ preventScroll: true })
          }
          // 记录按下瞬间的光标：若随后进入图元拖拽会话，期间沿用该 cursor 而不回落成十字线。
          drawingDragCursor =
            e.pointerType === 'touch' ? null : (containerRef.value?.style.cursor ?? 'crosshair')
          return true
        case 'pointermove': {
          const container = containerRef.value
          if (!container) return true
          if (!isEditingLineLabel.value) {
            lineLabelTarget.value =
              drawingController.value?.getLineLabelTarget(e, container) ?? null
          }
          return true
        }
        case 'pointerleave': {
          const related = e.relatedTarget as Node | null
          if (tooltipLayerRef.value && related && tooltipLayerRef.value.contains(related)) {
            return false
          }
          if (!isEditingLineLabel.value) lineLabelTarget.value = null
          drawingDragCursor = null
          return true
        }
        case 'pointercancel':
        case 'lostpointercapture':
          drawingDragCursor = null
          return true
        default:
          return true
      }
    },
    intercept: {
      onPointerDown: (event, container) => {
        if (handleRangePointerDown(event, container)) {
          drawingDragCursor = null
          return true
        }
        const control = drawingController.value?.getControlTarget(event, container) ?? null
        if (control !== null && openTimeframeMenu(control, container)) {
          drawingDragCursor = null
          return true
        }
        return Boolean(drawingController.value?.onPointerDown(event, container))
      },
      onPointerMove: (event, container) => {
        if (handleRangePointerMove(event, container)) return true
        // 预览/拖拽只在会话层；UI 列表仍订 kernel.drawings，此处不镜像会话态
        return Boolean(drawingController.value?.onPointerMove(event, container))
      },
      onPointerUp: (event, container) => {
        if (handleRangePointerUp(event, container)) {
          drawingDragCursor = null
          return true
        }
        if (drawingController.value?.onPointerUp(event, container)) {
          drawingDragCursor = null
          return true
        }
        return false
      },
    },
    afterPointer(e) {
      // 非绘图拖拽（平移/框选）也在这里收尾；图元拖拽在回调内已清空。
      if (e.type === 'pointerup') drawingDragCursor = null
    },
  }

  /** 右键在绘图区按命中来源打开图表或图元菜单；编辑控件内保留浏览器原生菜单。 */
  function onChartContextMenu(event: MouseEvent): void {
    if (
      event.target instanceof Element &&
      event.target.closest('input, textarea, [contenteditable]:not([contenteditable="false"])')
    )
      return
    event.preventDefault()
    const container = containerRef.value
    if (!container) return
    const rect = container.getBoundingClientRect()
    const source = resolveContextMenuSource(drawingController.value, {
      kind: 'canvas',
      x: event.clientX - rect.left,
      y: event.clientY - rect.top,
    })
    contextMenuSource.value = source
    if (source.kind === 'drawing') captureDrawingContextMenu(source.drawingId)
    else {
      const y = event.clientY - rect.top
      const chart = controller.value
      const pricePaneId = chart?.pricePaneId.peek()
      const pane = paneAxisItems.value.find((item) => item.id === pricePaneId)
      const price =
        chart && pricePaneId && pane && y >= pane.top && y < pane.top + pane.height
          ? chart.yToPrice(pricePaneId, y - pane.top)
          : null
      captureContextMenuPrice(price)
    }
    chartMenu.anchorAt(event.clientX, event.clientY)
  }

  /** 打开选中放大镜的周期 chip 菜单；选项来自控制器按数据源能力投影后的设置声明。 */
  function openTimeframeMenu(control: DrawingControlTarget, container: HTMLElement): boolean {
    const chart = controller.value
    if (!chart) return false
    const reading = chart.getDrawingSettings([control.drawingId])
    const field = reading.schema.fields.find((item) => item.path === 'params.timeframe')
    if (!field || field.kind !== 'select' || field.options === undefined) return false
    const current = reading.values['params.timeframe']
    timeframeDrawingId.value = control.drawingId
    timeframeMenuGroups.value = [
      {
        id: 'timeframe',
        label: '更细周期',
        items: field.options.map((option) => ({
          id: option.value,
          label: option.label,
          checked: option.value === current,
          selection: 'radio' as const,
        })),
      },
    ]
    const rect = container.getBoundingClientRect()
    timeframeMenu.anchor.value = {
      kind: 'point',
      x: rect.left + control.rect.x,
      y: rect.top + control.rect.y + control.rect.height + 4,
    }
    timeframeMenu.open.value = true
    return true
  }

  /** 周期菜单选中：走统一设置 patch，和面板编辑同一条写回路径。 */
  function onTimeframeMenuSelect(_groupId: string, itemId: string): void {
    const drawingId = timeframeDrawingId.value
    if (drawingId !== null) {
      controller.value?.applyDrawingSettings([drawingId], { 'params.timeframe': itemId })
    }
    timeframeMenu.close()
  }

  /** 菜单项动作按打开瞬间的来源分发；动作本身只读取各自快照。 */
  function onContextMenuSelect(_groupId: string, itemId: string, parentId?: string): void {
    const { kind } = contextMenuSource.value
    if (kind === 'indicator') {
      if (parentId === TIMEFRAME_VISIBILITY_ITEM) indicatorVisibilityMenu.select(itemId)
    } else if (kind === 'drawing') {
      selectDrawingContextMenuItem(itemId, parentId)
    } else {
      selectChartContextMenuItem(itemId)
    }
  }

  /** 图例移动菜单选中目标后交给图例命令面执行。 */
  function onLegendMoveMenuSelect(_groupId: string, itemId: string): void {
    selectLegendMoveMenu(itemId)
  }

  function onDoubleClick(e: MouseEvent) {
    const container = containerRef.value
    if (!container) return
    const rect = container.getBoundingClientRect()
    const mouseX = e.clientX - rect.left
    const mouseY = e.clientY - rect.top

    const hitDrawing = drawingController.value?.hitTestAt(mouseX, mouseY)
    if (hitDrawing) {
      openDrawingSettings(hitDrawing.id)
      return
    }

    if (kLineLevel.value !== KLinePeriod.Daily || !controller.value) return

    const index = controller.value.getLogicalIndexAtX(mouseX)
    if (index == null) return

    const timestamp = controller.value.getTimestampAtLogicalIndex(index)
    if (timestamp == null) return

    // 双击进入分时前复用与分时下拉一致的品种能力校验；无会话的数据源（如 MT5）直接忽略，避免触发未注册会话异常。
    if (!ensureTimeShareSupported()) return
    symbolCommandError.value = null

    const d = new Date(timestamp)
    const shD = new Date(d.toLocaleString('en-US', { timeZone: 'Asia/Shanghai' }))
    const yyyymmdd = shD.getFullYear() * 10000 + (shD.getMonth() + 1) * 100 + shD.getDate()

    try {
      const ctrl = controller.value
      const current = ctrl?.symbols.peek()[0]
      if (!ctrl || !current) return
      ctrl.setPrimaryMarket({ ...current, period: TIME_SHARE_PERIOD }, { date: yyyymmdd })
    } catch (error) {
      if (currentSymbolItem.value) {
        symbolCommandError.value = formatUnsupportedSymbolMessage(currentSymbolItem.value, error)
      }
      return
    }
    emit('kLineLevelChange', 'timeshare')
  }

  // ── Width / Zoom / Expose ──
  /**
   * 导航浮层相对 .chart-main 的水平偏移。
   * 浮层挂在含轴的图表外框上，外框中点比可见绘图区中点偏出两轴宽度差的一半，
   * 传入该差值让浮层对准绘图区；轴换到左侧后偏移方向自然翻转。
   */
  const navOffsetX = computed(() => (leftAxisHostWidth.value - axisHostWidth.value) / 2)

  function applyZoomToLevel(targetLevel: number, anchorX?: number) {
    controller.value?.zoomToLevel(targetLevel, anchorX)
  }

  defineExpose({
    scheduleRender,
    addSubPane,
    removeSubPane,
    switchSubIndicator,
    clearAllSubPanes,
    zoomToLevel: applyZoomToLevel,
    zoomIn: (anchorX?: number) => {
      if (zoomLevel.value === null) return
      applyZoomToLevel(zoomLevel.value + 1, anchorX)
    },
    zoomOut: (anchorX?: number) => {
      if (zoomLevel.value === null) return
      applyZoomToLevel(zoomLevel.value - 1, anchorX)
    },
    getZoomLevel: () => zoomLevel.value,
    getZoomLevelCount: () => controller.value?.getZoomLevelCount() ?? 10,
    getController: () => controller.value,
    /** 由宿主（侧栏底部设置项）打开图表设置。 */
    openSettings,
  })

  // ── Lifecycle Setup ──

  let cleanupChartCallbacks: (() => void) | null = null

  function initChart(
    container: HTMLDivElement,
    canvasLayer: HTMLDivElement,
    rightAxisLayer: HTMLDivElement,
    xAxisCanvas: HTMLCanvasElement,
  ): Promise<ChartController> {
    const ctrl = createChartController({
      container,
      runtime: props.runtime,
      canvasLayer,
      rightAxisLayer,
      leftAxisLayer: leftAxisLayerRef.value ?? undefined,
      leftAxisWidth: props.rightAxisWidth + props.priceLabelWidth,
      xAxisCanvas,
      theme: _initialTheme,
      initialZoomLevel: props.initialZoomLevel,
      zoomLevels: props.zoomLevels,
      yPaddingPx: props.yPaddingPx,
      rightAxisWidth: props.rightAxisWidth,
      bottomAxisHeight: props.bottomAxisHeight,
      priceLabelWidth: props.priceLabelWidth,
      minKWidth: props.minKWidth,
      maxKWidth: props.maxKWidth,
      settings: props.settings,
      layoutRestore: props.restoreLayout,
      layoutStorageId: props.layoutStorageId,
      scripts: appRuntime?.scriptTools,
    })
    return ctrl
  }

  function setupChartCallbacks(ctrl: ChartController): () => void {
    const unsubscribeTheme = ctrl.theme.subscribe(() => {
      const newTheme = ctrl.theme.peek()
      emit('themeChange', newTheme)
    })

    return () => {
      unsubscribeTheme()
    }
  }

  /** 只取 props.settings 中显式声明（非 undefined）的 key，未声明项保留内核当前值。 */
  function declaredSettings(settings: Partial<ChartSettings>): Partial<ChartSettings> {
    return Object.fromEntries(
      Object.entries(settings).filter(([, value]) => value !== undefined),
    ) as Partial<ChartSettings>
  }

  /** 受控指标引用的定义实现按需加载；加载失败时由同步方法拒绝写入并给出提示。 */
  async function loadControlledIndicators(ctrl: ChartController): Promise<void> {
    const ids = (props.indicators ?? [])
      .filter((indicator) => indicator.enabled)
      .map((indicator) => indicator.definitionId)
    if (ids.length === 0) return
    try {
      await ctrl.loadIndicators(ids)
    } catch (err) {
      console.error('[KLineChart] loading indicators failed:', err)
    }
  }

  /** 将受控业务 props 按固定顺序同步到 ChartController。 */
  function applyControlledChartProps(ctrl: ChartController, initial = false): void {
    if (props.indicators !== undefined) {
      for (const indicator of ctrl.indicators.peek()) {
        ctrl.removeIndicator(indicator.id)
      }
      for (const indicator of props.indicators) {
        if (indicator.enabled) {
          ctrl.addIndicator(indicator.definitionId, indicator.params)
        }
      }
    }

    if (props.symbols !== undefined && (!initial || ctrl.symbols.peek().length === 0)) {
      if (initial) {
        const { currentSymbol, unreadableSymbol } = ctrl.exportLayout()
        if (currentSymbol || unreadableSymbol !== undefined) return
      }
      // 受控 symbols = [主品种, ...对比品种]；对比集合独立写入，首项作为普通序列推入保证可比对。
      ctrl.setPrimaryMarket(props.symbols[0] ?? null)
      ctrl.setComparisonSpecs(props.symbols.length > 1 ? props.symbols : [])
    }
  }

  // ── onMounted ──
  onMounted(async () => {
    void restoreWatchlist()

    const container = containerRef.value
    const chartMain = chartMainRef.value
    if (!container || !chartMain) return

    // 1) 创建 Chart 控制器（使用模板 DOM 元素）
    const canvasLayer = container.querySelector<HTMLDivElement>('.canvas-layer')
    const xAxisCanvas = container.querySelector<HTMLCanvasElement>('.x-axis-canvas')
    const rightAxisLayer = chartMain.querySelector<HTMLDivElement>('.right-axis-host')
    let ctrl: ChartController
    try {
      ctrl = await initChart(container, canvasLayer!, rightAxisLayer!, xAxisCanvas!)
    } catch (err) {
      console.error('[KLineChart] initChart failed:', err)
      return
    }
    // 受控指标的实现须在首次同步前就绪，保证其与首批行情同帧计算。
    await loadControlledIndicators(ctrl)
    if (!containerRef.value || !chartMainRef.value) {
      // 组件在 await 期间已卸载：此时 ctrl 尚未写入 controller.value，需主动释放。
      ctrl.dispose()
      return
    }
    controller.value = ctrl
    // 2) 输入接线：绘图区与价格轴是兄弟节点，由共同父节点接收滚轮事件。
    disposeChartInput = bindChartInput(
      ctrl,
      {
        surface: container,
        wheelTarget: chartMain,
        axisTargets: [leftAxisLayerRef.value, rightAxisLayer].filter(
          (element): element is HTMLDivElement => element !== null && element !== undefined,
        ),
      },
      chartInputHooks,
    )
    emit('controllerReady', ctrl)

    // controllerReady 监听可能同步卸载组件；DOM ref 被清空后继续接线会在已销毁实例上遗留订阅。
    if (!containerRef.value || !chartMainRef.value) return

    // 3) 信号回调（必须在 registerSymbols 之前建立，否则订阅收不到初始通知）
    cleanupChartCallbacks = setupChartCallbacks(ctrl)

    // 指标必须在 data source 首次加载前创建，避免 scheduler 漏掉首帧计算。
    applyControlledChartProps(ctrl, true)

    // 4) 绘图交互控制器
    setupDrawing(ctrl)

    // 5) 交互初始化与图例接线（interactionState 订阅由 useInteractionBridge 管理）
    applyLegendRenderMode(ctrl, hasLegendSlot.value)
  })

  // ── onUnmounted & Watchers ──
  onUnmounted(() => {
    disposeChartInput?.()
    disposeChartInput = null
    cleanupChartCallbacks?.()
    cleanupChartCallbacks = null
    applyLegendRenderMode(controller.value, false)
    const ctrl = controller.value
    if (ctrl) {
      if (ctrl.isDrawingSettingsPreviewing()) ctrl.cancelDrawingSettingsPreview()
      controller.value = null
      ctrl.dispose()
    }
    drawingController.value = null
  })

  // kWidth/kGap 由 zoomLevel 派生，不再通过 props 直接修改
  // 如需程序化控制缩放，请使用 expose 的 zoomToLevel/zoomIn/zoomOut 方法

  watch(
    () => props.yPaddingPx,
    (newVal) => {
      controller.value?.updateOptionsFacade({ yPaddingPx: newVal })
    },
  )

  // 受控业务 props 使用同一条同步路径；指标总是在 data source 之前创建。
  watch(
    [() => props.symbols, () => props.indicators],
    async () => {
      const ctrl = controller.value
      if (!ctrl) return
      await loadControlledIndicators(ctrl)
      // 同步时读取最新 props；加载期间被替换的控制器不再写入。
      if (controller.value === ctrl) applyControlledChartProps(ctrl)
    },
    { deep: true },
  )

  // 受控设置只覆盖显式声明的 key，未声明部分保留活动布局值。
  watch(
    () => props.settings,
    (next) => {
      if (next === undefined || !controller.value) return
      controller.value.updateSettingsFacade(declaredSettings(next))
    },
    { deep: true },
  )
</script>

<style scoped>
  .chart-wrapper {
    font-variant-numeric: tabular-nums;
    --kmap-height: var(--kmap-chart-height, 100%);
    --kmap-width: var(--kmap-chart-width, 100%);

    --chart-bg: var(--klc-color-ui-background);
    --chart-bg-secondary: var(--klc-color-ui-background);
    --chart-border: var(--klc-color-ui-border);
    --chart-border-active: var(--klc-color-ui-accent);
    --chart-text: var(--klc-color-ui-text);
    --chart-text-secondary: var(--klc-color-ui-muted);

    /* 表面框架契约：桌面为内嵌卡片，移动端只覆盖这些变量切换为满屏，不复制布局树。 */
    --chart-frame-radius: var(--klc-radius-md);
    --chart-frame-border-width: 1px;
    --chart-frame-inline-end: calc(var(--klc-space-4, 4px) + var(--klc-space-2, 2px));
    --chart-stage-background: var(--klc-color-ui-surround-background);
    --chart-grid-gap: var(--klc-space-4, 4px);
    --chart-grid-background: transparent;
    --chart-pane-radius: var(--klc-radius-sm);
    --chart-pane-border-width: 1px;
    --chart-pane-focus-inset: 0px;
    --chart-main-focus-inset: 0px;

    display: flex;
    align-items: stretch;
    width: var(--kmap-width);
    height: var(--kmap-height);
    min-height: 300px;
    flex-direction: row;
    margin: 0;
    padding: 0;
    box-sizing: border-box;
    gap: 0;
  }

  .chart-wrapper--flush {
    --chart-frame-radius: var(--klc-radius-0);
    --chart-frame-border-width: 0px;
    --chart-frame-inline-end: 0px;
    --chart-stage-background: var(--chart-bg);
    --chart-grid-gap: 1px;
    --chart-grid-background: var(--chart-border);
    --chart-pane-radius: var(--klc-radius-0);
    --chart-pane-border-width: 0px;
    --chart-pane-focus-inset: 1px;
    --chart-main-focus-inset: 1px;
  }

  .chart-workspace {
    position: relative;
    min-width: 0;
    flex: 1 1 auto;
    display: flex;
    flex-direction: column;
    gap: 0;
    border-radius: var(--chart-frame-radius);
    /* 图表内部存在高 z-index 的叠加层，隔离为独立层叠上下文，
       避免它们越过自选股面板滑出动画（后者靠 DOM 顺序天然在上层）。 */
    isolation: isolate;
  }

  .mobile-top-toolbar {
    display: flex;
    flex: none;
    align-items: center;
    gap: var(--klc-space-8);
    box-sizing: border-box;
    min-block-size: var(--klc-density-touch);
    padding: var(--klc-space-4) var(--klc-space-8);
    border-block-end: 1px solid var(--klc-color-ui-border);
    background: var(--klc-color-ui-surround-background);
  }

  .mobile-top-toolbar__host,
  .mobile-top-toolbar__actions {
    display: flex;
    flex: none;
    align-items: center;
    gap: var(--klc-space-4);
  }

  .mobile-top-toolbar__context {
    display: flex;
    flex: 0 1 auto;
    align-items: center;
    gap: var(--klc-space-4);
    min-inline-size: 0;
  }

  .mobile-top-toolbar__context :deep(.symbol-selector) {
    min-inline-size: 0;
  }

  .mobile-top-toolbar__context :deep(.symbol-chip) {
    max-inline-size: 38vw;
  }

  .mobile-top-toolbar__context :deep(.symbol-chip__code) {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .mobile-top-toolbar__period {
    display: inline-flex;
    flex: none;
    align-items: center;
    gap: var(--klc-space-4);
  }

  .mobile-top-toolbar__period-label {
    white-space: nowrap;
  }

  .mobile-top-toolbar__spacer {
    flex: 1 1 auto;
  }

  .chart-stage {
    flex: 1;
    min-height: 255px;
    display: flex;
    align-items: stretch;
    gap: 0;
    /* 绘图区圆角外侧露出的必须是 chrome 底色，否则页面白底会在角上形成一个尖角白块。 */
    background: var(--chart-stage-background);
  }

  .chart-right {
    flex: 1 1 auto;
    min-width: 0;
    min-height: 0;
    box-sizing: border-box;
    padding-inline-end: var(--chart-frame-inline-end);
    display: flex;
    flex-direction: column;
    gap: 0;
  }

  .chart-main {
    flex: 1 1 auto;
    min-width: 0;
    min-height: 0;
    /* 绘图区框架由表面 Token 控制：桌面为圆角卡片，移动端满屏无框。 */
    border: var(--chart-frame-border-width) solid var(--chart-border);
    border-radius: var(--chart-frame-radius);
    /* 圆角处裁掉画布与轴的直角，避免外框出现白边。 */
    overflow: hidden;
    /* 截图克隆按该容器尺寸设置宽高，避免边框额外撑大后被裁掉。 */
    box-sizing: border-box;
    display: flex;
    align-items: stretch;
    gap: 0;
    position: relative;
  }

  .chart-brand {
    position: absolute;
    /* 绘图区左边缘与图表底边共用同一个内边距。 */
    --chart-brand-inset: 24px;
    /* 品牌锚定绘图区左边缘，随分时左轴或左侧价格轴的宽度移动。 */
    left: calc(var(--chart-brand-axis-width) + var(--chart-brand-inset));
    bottom: var(--chart-brand-inset);
    /* 品牌与时间轴区域重叠，放在画布层上方、交互浮层下方。 */
    z-index: 28;
    color: var(--klc-color-ui-text);
    opacity: 0.3;
    font-family: var(--klc-font-family-brand);
    font-size: 14px;
    font-weight: var(--klc-font-weight-brand);
    line-height: 1;
    text-decoration: none;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }

  .chart-brand-mark {
    display: block;
    flex: none;
    width: auto;
    height: 14px;
  }

  .pane-separator-layer {
    position: absolute;
    inset: 0;
    pointer-events: none;
    /* 高于 canvas-layer(26)，分隔线与拖拽手柄才不会被网格/蜡烛画布盖住；低于 tooltip(30)。 */
    z-index: 27;
  }

  .pane-separator-line {
    position: absolute;
    left: 0;
    right: 0;
    height: 0;
    border-top: 1px solid var(--chart-border);
    opacity: 1;
    box-sizing: border-box;
    transition:
      border-top-color 120ms ease,
      border-top-width 120ms ease,
      margin-top 120ms ease,
      opacity 120ms ease;
  }

  .pane-separator-line.is-active {
    border-top-color: var(--chart-border-active);
    border-top-width: 2px;
    margin-top: -1px;
  }

  .chart-stage.is-resizing-pane,
  .chart-stage.is-hovering-pane-separator {
    cursor: ns-resize;
  }

  .chart-stage.is-hovering-kline {
    cursor: pointer;
  }

  .chart-stage.is-hovering-axis {
    cursor: ns-resize;
  }

  .chart-stage.is-dragging {
    cursor: grabbing;
  }

  /* 绘图区与左右轴共用布局、背景和手势规则。 */
  .chart-container,
  .left-axis-host,
  .right-axis-host {
    position: relative;
    min-height: inherit;
    box-sizing: border-box;
    background: var(--chart-bg);
    -webkit-touch-callout: none;
    -webkit-user-select: none;
    user-select: none;
    touch-action: none;
  }

  .chart-container {
    flex: 1 1 auto;
    overflow-x: auto;
    overflow-y: hidden;
    scrollbar-width: none;
    -ms-overflow-style: none;
  }

  .drawing-line-label-editor {
    position: absolute;
    z-index: 21;
    pointer-events: auto;
    color: var(--klc-color-ui-text);
    line-height: var(--klc-typography-line-height-tight);
  }

  /* 外框绘制在容器上：提示态与编辑态共用同一外框，几何完全一致。
     内容盒必须等于画布文本块，故子元素 padding/border 均为 0，避免锚点漂移。 */
  .drawing-line-label-editor::before {
    content: '';
    position: absolute;
    z-index: -1;
    inset: -3px -8px;
    border: 1px solid var(--klc-color-ui-border);
    border-radius: 6px;
    background: var(--klc-color-ui-surface);
    box-shadow:
      0 2px 8px rgba(0, 0, 0, 0.08),
      0 1px 2px rgba(0, 0, 0, 0.04);
    transition:
      background var(--klc-motion-dur-fast) var(--klc-motion-ease-standard),
      border-color var(--klc-motion-dur-fast) var(--klc-motion-ease-standard);
  }

  .drawing-line-label-editor.is-placeholder {
    color: var(--klc-color-ui-muted);
  }

  .drawing-line-label-editor.is-placeholder::before {
    border-style: dashed;
  }

  .drawing-line-label-editor:hover::before {
    border-color: var(--klc-color-ui-border-strong);
    background: var(--klc-color-ui-hover);
  }

  .drawing-line-label-editor__prompt {
    display: block;
    padding: 0;
    border: 0;
    color: inherit;
    background: transparent;
    font: inherit;
    line-height: inherit;
    text-align: inherit;
    white-space: pre;
    cursor: text;
  }

  .drawing-line-label-editor__input {
    display: block;
    width: 140px;
    height: calc(var(--klc-typography-line-height-tight) * 1em);
    padding: 0;
    border: 0;
    color: inherit;
    caret-color: var(--klc-color-ui-accent);
    background: transparent;
    font: inherit;
    line-height: inherit;
    text-align: inherit;
    outline: none;
  }

  .chart-container::-webkit-scrollbar {
    display: none;
  }

  .right-axis-host {
    flex: 0 0 auto;
    border-left: 1px solid var(--chart-border);
  }

  /* 左侧轴带独立占据 flex 宽度，容器缩放由 Core 的 ResizeObserver 感知。 */
  .left-axis-host {
    position: relative;
    flex: 0 0 auto;
    border-right: 1px solid var(--chart-border);
  }

  .left-axis-host > canvas {
    display: block;
  }

  /* 轴画布由 Core 动态创建，定位与叠层由 Core 管理，Vue 只负责显示样式。 */
  .right-axis-host > canvas {
    display: block;
  }

  .scroll-content {
    min-height: inherit;
    /* 首帧就撑满容器：canvas 层用 bottom 锚定时间轴，层高必须与容器一致，否则时间轴会从顶部跳到底部。 */
    height: 100%;
    position: relative;
  }

  .range-selection-overlay {
    position: absolute;
    top: 0;
    z-index: 25;
    box-sizing: border-box;
    /* 选区与图表共用 chart.selection* Token，不在组件里按 accent 百分比现算。 */
    border: 1px solid var(--klc-color-selection-stroke);
    background: var(--klc-color-selection-fill);
    pointer-events: none;
  }

  .range-selection-handle {
    position: absolute;
    top: 0;
    bottom: 0;
    width: 8px;
    cursor: ew-resize;
    pointer-events: auto;
    z-index: 101;
  }

  .range-selection-handle--left {
    left: -4px;
  }

  .range-selection-handle--right {
    right: -4px;
  }

  .main-legend-overlay {
    position: absolute;
    z-index: 8;
    pointer-events: none;
    font-size: 12px;
    line-height: 18px;
    color: var(--klc-color-ui-text);
  }

  .canvas-layer {
    position: sticky;
    left: 0;
    top: 0;
    /* 与 scroll-content 同高，使 x 轴 canvas 首帧就落在底部；Core 之后写入的 px 高度与之一致。 */
    height: 100%;
    z-index: 26;
    pointer-events: none;
  }

  .tooltip-layer {
    position: absolute;
    inset: 0;
    pointer-events: none;
    z-index: 30;
  }

  .chart-grid-stage {
    flex: 1 1 auto;
    min-width: 0;
    min-height: 0;
    display: flex;
    flex-direction: column;
  }

  .chart-grid-stage.is-multi {
    display: grid;
    gap: var(--chart-grid-gap);
    background: var(--chart-grid-background);
  }

  .chart-main.is-grid-focused {
    border-color: var(--chart-border-active);
    box-shadow: inset 0 0 0 var(--chart-main-focus-inset) var(--chart-border-active);
    box-sizing: border-box;
  }

</style>

<style>
  .plot-canvas {
    position: absolute;
    left: 0;
    top: 0;
    display: block;
  }

  .x-axis-canvas {
    position: absolute;
    left: 0;
    bottom: 0;
    display: block;
    z-index: 10;
  }
</style>

<style>
  * {
    -webkit-tap-highlight-color: transparent;
  }
</style>
