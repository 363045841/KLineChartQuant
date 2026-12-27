<!-- 轴布局控件层：直接渲染 Core 轴布局快照中的每条轴带与轴列。 -->
<template>
  <div class="pane-axis-controls" :style="bandStyle">
    <PaneAxisSettings
      v-for="column in band.columns"
      :key="column.axisId"
      :controller="controller"
      :axis-id="column.axisId"
      :hovered="hoveredAxisId === column.axisId"
      :band-kind="band.kind"
      :style="columnStyle(column)"
    />
  </div>
</template>

<script setup lang="ts">
  import type { ChartAxisBand, ChartController } from '@363045841yyt/klinechart-core/controllers'
  import { computed } from 'vue'
  import PaneAxisSettings from './PaneAxisSettings.vue'

  const props = defineProps<{
    controller: ChartController | null
    /** Core 已提交的轴带快照；几何原样消费，不再在 Vue 重新推导。 */
    band: ChartAxisBand
    /** 当前侧轴宿主宽度，同样来自 Core 轴布局快照。 */
    hostWidth: number
    /** 指针所在轴；快捷按钮只跟随这一条轴。 */
    hoveredAxisId: string | null
  }>()

  const bandStyle = computed(() => ({
    top: `${props.band.top}px`,
    width: `${props.hostWidth}px`,
    height: `${props.band.height}px`,
  }))

  const columnStyle = (column: ChartAxisBand['columns'][number]) => ({
    left: `${column.left}px`,
    width: `${column.width}px`,
  })
</script>

<style scoped>
  .pane-axis-controls {
    position: absolute;
    left: 0;
    z-index: 2;
    /* 设置层覆盖整列，只让入口本身接收指针，否则会吞掉绘图区交互。 */
    pointer-events: none;
  }
</style>
