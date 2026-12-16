<!-- 宫格拓扑图标：矩形全部由 TopologyGrid 派生，触发器与选择器共用同一份几何。 -->
<template>
  <svg
    class="topology-glyph"
    viewBox="0 0 18 14"
    :style="{ width: `${width}px`, height: `${height}px` }"
    aria-hidden="true"
  >
    <rect
      v-for="(rect, index) in rects"
      :key="index"
      :x="rect.x"
      :y="rect.y"
      :width="rect.width"
      :height="rect.height"
      rx="0.9"
      fill="none"
      stroke="currentColor"
      stroke-width="1.25"
    />
  </svg>
</template>

<script setup lang="ts">
  import type { MultiChartTopology } from '@363045841yyt/klinechart-core'
  import {
    topologyGlyphRects,
    topologyGridOf,
  } from '@vue-src/features/multi-chart/topologyGlyph.js'
  import { computed } from 'vue'

  const props = withDefaults(
    defineProps<{
      topology: MultiChartTopology
      /** 图标显示宽度；默认 18px。 */
      width?: number
      /** 图标显示高度；默认 14px。 */
      height?: number
    }>(),
    { width: 18, height: 14 },
  )

  const rects = computed(() => topologyGlyphRects(topologyGridOf(props.topology)))
</script>

<style scoped>
  .topology-glyph {
    display: block;
    flex: 0 0 auto;
  }
</style>
