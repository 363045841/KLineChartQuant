<!--
  同屏多图分屏副窗格：
  - 与主图共享同一个 MarketRuntime 连接池与行情缓存；
  - 默认使用 canvas 渲染后端，确保 4 / 6 / 8 宫格并发挂载不耗尽浏览器 WebGL 上下文；
  - 支持品种/周期/时间轴联动与跨周期时间戳十字线对齐。
-->
<template>
  <section
    class="secondary-chart-pane"
    :class="{ 'is-focused': focused }"
    :aria-label="`分屏窗格 ${paneLabel}`"
    @pointerdown="emit('focus')"
    @pointerleave="onPointerLeave"
  >
    <header class="secondary-chart-pane__header">
      <div
        class="secondary-chart-pane__ident"
        :title="symbolName ? `${symbolCode} · ${symbolName}` : symbolCode"
      >
        <SymbolAvatar v-if="avatarSymbol" :symbol="avatarSymbol" size="xs" />
        <span class="secondary-chart-pane__code">{{ symbolCode }}</span>
      </div>

      <div class="secondary-chart-pane__periods" role="group" aria-label="窗格周期切换">
        <button
          v-for="p in SECONDARY_QUICK_PERIODS"
          :key="p.value"
          type="button"
          class="secondary-chart-pane__period"
          :class="{ 'is-active': localPeriod === p.value }"
          :aria-pressed="localPeriod === p.value"
          @click.stop="selectPeriod(p.value)"
        >
          {{ p.label }}
        </button>
      </div>

      <div class="secondary-chart-pane__actions">
        <span v-if="syncedBarSummary" class="secondary-chart-pane__readout">
          {{ syncedBarSummary }}
        </span>
        <BaseTooltip :content="maximized ? '还原多图宫格 (Alt+Enter)' : '最大化此窗格 (Alt+Enter)'" placement="bottom">
          <BaseIconButton
            :label="maximized ? '还原多图宫格' : '最大化此窗格'"
            @click.stop="emit('toggle-maximize')"
          >
            <IconTablerMinimize v-if="maximized" aria-hidden="true" />
            <IconTablerMaximize v-else aria-hidden="true" />
          </BaseIconButton>
        </BaseTooltip>
      </div>
    </header>

    <div ref="stageHostRef" class="secondary-chart-pane__stage">
      <div ref="containerRef" class="secondary-chart-pane__container" tabindex="0">
        <div class="scroll-content secondary-chart-pane__scroll">
          <div ref="canvasLayerRef" class="secondary-chart-pane__canvas-layer">
            <canvas
              ref="xAxisCanvasRef"
              class="secondary-chart-pane__x-axis"
              style="width: 100%; height: 22px"
            />
          </div>
        </div>
      </div>
      <div
        ref="rightAxisRef"
        class="secondary-chart-pane__right-axis"
        :style="{ width: `${rightAxisWidthPx}px` }"
        aria-label="价格轴"
      />
      <div
        v-if="syncedCrosshairX !== null"
        class="secondary-chart-pane__sync-line"
        :style="{ transform: `translateX(${syncedCrosshairX}px)` }"
        aria-hidden="true"
      />
    </div>
  </section>
</template>

<script setup lang="ts">
  import type { ChartController } from '@363045841yyt/klinechart-core/controllers'
  import type { KLinePeriod } from '@363045841yyt/klinechart-core/market-data'
  import BaseIconButton from '@vue-src/components/common/button/BaseIconButton.vue'
  import BaseTooltip from '@vue-src/components/common/overlay/BaseTooltip.vue'
  import SymbolAvatar from '@vue-src/components/symbol/logo/SymbolAvatar.vue'
  import {
    SECONDARY_QUICK_PERIODS,
    type SecondaryChartPaneProps,
    useSecondaryChartPane,
  } from '@vue-src/composables/chart/useSecondaryChartPane.js'
  import { shallowRef } from 'vue'
  import IconTablerMaximize from '~icons/tabler/maximize'
  import IconTablerMinimize from '~icons/tabler/minimize'

  const props = defineProps<SecondaryChartPaneProps>()

  const emit = defineEmits<{
    focus: []
    'toggle-maximize': []
    'controller-ready': [cellId: string, controller: ChartController | null]
    'period-change': [period: KLinePeriod]
    'crosshair-move': [cellId: string, timestamp: number | null]
  }>()

  const stageHostRef = shallowRef<HTMLElement | null>(null)
  const containerRef = shallowRef<HTMLDivElement | null>(null)
  const canvasLayerRef = shallowRef<HTMLDivElement | null>(null)
  const xAxisCanvasRef = shallowRef<HTMLCanvasElement | null>(null)
  const rightAxisRef = shallowRef<HTMLDivElement | null>(null)

  const {
    localPeriod,
    rightAxisWidthPx,
    syncedCrosshairX,
    syncedBarSummary,
    symbolCode,
    symbolName,
    avatarSymbol,
    paneLabel,
    selectPeriod,
    onPointerLeave,
  } = useSecondaryChartPane(
    props,
    {
      stageHostRef,
      containerRef,
      canvasLayerRef,
      xAxisCanvasRef,
      rightAxisRef,
    },
    {
      onControllerReady: (cellId, ctrl) => emit('controller-ready', cellId, ctrl),
      onPeriodChange: (period) => emit('period-change', period),
      onCrosshairMove: (cellId, ts) => emit('crosshair-move', cellId, ts),
    },
  )
</script>

<style scoped>
  .secondary-chart-pane {
    position: relative;
    display: flex;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
    border: 1px solid var(--klc-color-border-light);
    border-radius: var(--klc-radius-sm, 4px);
    background: var(--klc-color-ui-background);
    overflow: hidden;
    box-sizing: border-box;
  }

  .secondary-chart-pane.is-focused {
    border-color: var(--klc-color-ui-accent);
  }

  .secondary-chart-pane__header {
    flex: 0 0 auto;
    display: flex;
    align-items: center;
    gap: var(--klc-space-6, 6px);
    height: 28px;
    padding: 0 var(--klc-space-6, 6px) 0 var(--klc-space-8, 8px);
    border-bottom: 1px solid var(--klc-color-border-light);
    background: var(--klc-color-ui-surround-background);
    font-size: var(--klc-text-label-12-font-size, 11px);
    overflow-x: auto;
    scrollbar-width: none;
  }

  .secondary-chart-pane__header::-webkit-scrollbar {
    display: none;
  }

  .secondary-chart-pane__ident {
    display: inline-flex;
    align-items: center;
    gap: var(--klc-space-6, 6px);
    min-width: 0;
    white-space: nowrap;
  }

  .secondary-chart-pane__code {
    color: var(--klc-color-ui-text);
    font-variant-numeric: tabular-nums;
  }

  .secondary-chart-pane__periods {
    display: inline-flex;
    align-items: center;
    gap: var(--klc-space-2, 2px);
  }

  .secondary-chart-pane__period {
    padding: var(--klc-space-2, 2px) var(--klc-space-4, 4px);
    border: 0;
    border-radius: var(--klc-radius-xs, 2px);
    background: transparent;
    color: var(--klc-color-ui-muted);
    font: inherit;
    font-variant-numeric: tabular-nums;
    cursor: pointer;
    white-space: nowrap;
  }

  .secondary-chart-pane__period:hover {
    color: var(--klc-color-ui-text);
    background: var(--klc-color-ui-hover);
  }

  .secondary-chart-pane__period.is-active {
    color: var(--klc-color-ui-accent);
    background: var(--klc-color-ui-hover);
  }

  .secondary-chart-pane__actions {
    margin-left: auto;
    display: inline-flex;
    align-items: center;
    gap: var(--klc-space-4, 4px);
    flex: 0 0 auto;
  }

  .secondary-chart-pane__readout {
    color: var(--klc-color-ui-accent);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  .secondary-chart-pane__stage {
    position: relative;
    flex: 1 1 auto;
    display: flex;
    align-items: stretch;
    min-width: 0;
    min-height: 0;
    overflow: hidden;
  }

  .secondary-chart-pane__container {
    position: relative;
    flex: 1 1 auto;
    min-width: 0;
    min-height: 0;
    overflow-x: auto;
    overflow-y: hidden;
    scrollbar-width: none;
    user-select: none;
    touch-action: none;
    outline: none;
  }

  .secondary-chart-pane__container::-webkit-scrollbar {
    display: none;
  }

  .secondary-chart-pane__scroll {
    position: relative;
    height: 100%;
  }

  .secondary-chart-pane__canvas-layer {
    position: sticky;
    left: 0;
    top: 0;
    height: 100%;
    pointer-events: none;
  }

  .secondary-chart-pane__x-axis {
    position: absolute;
    left: 0;
    bottom: 0;
    display: block;
  }

  .secondary-chart-pane__right-axis {
    position: relative;
    flex: 0 0 auto;
    min-height: 0;
    touch-action: none;
    user-select: none;
  }

  .secondary-chart-pane__sync-line {
    position: absolute;
    top: 0;
    bottom: 0;
    left: 0;
    width: 0;
    border-left: 1px dashed var(--klc-color-ui-accent);
    opacity: 0.72;
    pointer-events: none;
    z-index: var(--klc-z-index-chart-overlay);
  }
</style>
