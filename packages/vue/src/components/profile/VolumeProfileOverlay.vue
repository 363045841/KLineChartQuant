<!--
  价格维度筹码与市场轮廓覆盖层：
  - 支持可见范围筹码（VRVP）、交易时段筹码（SVP）与市场轮廓字母矩阵（TPO）；
  - 逐帧与主图 Y 轴 priceToY 严格对齐，自动高亮 POC 控制点及 70% 价值区（VAH / VAL）。
-->
<template>
  <div
    v-if="mode !== 'off' && projected"
    class="volume-profile-overlay"
    aria-hidden="true"
    :style="{
      top: `${projected.paneTop}px`,
      height: `${projected.paneHeight}px`,
    }"
  >
    <div
      v-if="projected.vaHeight > 0"
      class="vp-value-area"
      :style="{
        top: `${projected.vaTop}px`,
        height: `${projected.vaHeight}px`,
      }"
    >
      <span class="vp-edge-tag vp-edge-tag--vah">VAH {{ projected.vahLabel }}</span>
      <span class="vp-edge-tag vp-edge-tag--val">VAL {{ projected.valLabel }}</span>
    </div>

    <div
      v-for="row in projected.rows"
      :key="row.index"
      class="vp-row"
      :class="{
        'is-va': row.inValueArea,
        'is-poc': row.isPoc,
        'is-tpo': mode === 'tpo',
      }"
      :style="{
        top: `${row.top}px`,
        height: `${row.height}px`,
      }"
    >
      <template v-if="mode === 'tpo'">
        <span class="vp-tpo-letters">{{ row.tpoLetters }}</span>
      </template>
      <template v-else>
        <div class="vp-bar-track" :style="{ width: `${row.widthPct}%` }">
          <span class="vp-bar-down" :style="{ width: `${row.downSharePct}%` }" />
          <span class="vp-bar-up" :style="{ width: `${row.upSharePct}%` }" />
        </div>
      </template>
    </div>

    <div
      v-if="projected.pocVisible"
      class="vp-poc-line"
      :style="{ top: `${projected.pocY}px` }"
    >
      <span class="vp-poc-tag">
        {{ mode.toUpperCase() }} POC {{ projected.pocLabel }}
      </span>
    </div>
  </div>
</template>

<script setup lang="ts">
  import type { VolumeProfileDisplayMode } from '@363045841yyt/klinechart-core'
  import {
    useVolumeProfileOverlay,
    type VolumeProfileOverlayController,
  } from '@vue-src/composables/chart/useVolumeProfileOverlay.js'
  import { toRef } from 'vue'

  export type { VolumeProfileOverlayController }

  const props = withDefaults(
    defineProps<{
      controller: VolumeProfileOverlayController | null
      mode?: VolumeProfileDisplayMode
    }>(),
    {
      mode: 'off',
    },
  )

  const { projected } = useVolumeProfileOverlay(toRef(props, 'controller'), toRef(props, 'mode'))
</script>

<style scoped>
  .volume-profile-overlay {
    position: absolute;
    right: 0;
    width: min(34%, 220px);
    pointer-events: none;
    overflow: hidden;
  }

  .vp-value-area {
    position: absolute;
    right: 0;
    left: 0;
    border-top: 1px dashed var(--klc-color-border-light);
    border-bottom: 1px dashed var(--klc-color-border-light);
    background: color-mix(in srgb, var(--klc-color-ui-accent) 5%, transparent);
  }

  .vp-edge-tag {
    position: absolute;
    left: var(--klc-space-4, 4px);
    padding: 0 var(--klc-space-4, 4px);
    color: var(--klc-color-ui-muted);
    font-size: var(--klc-text-label-12-font-size, 11px);
    line-height: 14px;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  .vp-edge-tag--vah {
    top: var(--klc-space-2, 2px);
  }

  .vp-edge-tag--val {
    bottom: var(--klc-space-2, 2px);
  }

  .vp-row {
    position: absolute;
    right: 0;
    left: 0;
    display: flex;
    align-items: center;
    justify-content: flex-end;
    opacity: 0.42;
  }

  .vp-row.is-va {
    opacity: 0.72;
  }

  .vp-row.is-poc {
    opacity: 0.94;
  }

  .vp-bar-track {
    display: flex;
    height: 100%;
    border-radius: var(--klc-radius-xs, 2px) 0 0 var(--klc-radius-xs, 2px);
    overflow: hidden;
  }

  .vp-bar-down {
    height: 100%;
    background: color-mix(
      in srgb,
      var(--klc-color-candle-down-body, var(--klc-color-ui-danger-text)) 64%,
      transparent
    );
  }

  .vp-bar-up {
    height: 100%;
    background: color-mix(
      in srgb,
      var(--klc-color-candle-up-body, var(--klc-color-ui-accent)) 68%,
      transparent
    );
  }

  .vp-tpo-letters {
    padding: 0 var(--klc-space-4, 4px);
    border-radius: var(--klc-radius-xs, 2px);
    background: color-mix(in srgb, var(--klc-color-ui-hover) 80%, transparent);
    color: var(--klc-color-ui-text);
    font-family: var(--klc-font-family-mono);
    font-size: var(--klc-text-label-12-font-size, 11px);
    line-height: 12px;
    letter-spacing: 0.04em;
    white-space: nowrap;
  }

  .vp-row.is-poc .vp-tpo-letters {
    background: color-mix(in srgb, var(--klc-color-ui-accent) 24%, transparent);
    color: var(--klc-color-ui-accent);
  }

  .vp-poc-line {
    position: absolute;
    left: 0;
    right: 0;
    height: 0;
    border-top: 1px solid var(--klc-color-ui-accent);
  }

  .vp-poc-tag {
    position: absolute;
    left: var(--klc-space-4, 4px);
    bottom: var(--klc-space-2, 2px);
    padding: 0 var(--klc-space-4, 4px);
    border-radius: var(--klc-radius-xs, 2px);
    background: var(--klc-color-ui-accent);
    color: var(--klc-color-ui-on-accent, var(--klc-color-ui-background));
    font-size: var(--klc-text-label-12-font-size, 11px);
    line-height: 14px;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
</style>
