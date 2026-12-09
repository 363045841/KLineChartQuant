<!-- Pane 轴带：每条轴列底部一个设置入口，快捷按钮与菜单同属该轴。 -->
<template>
  <div class="pane-axis-settings-layer" :style="bandStyle">
    <PaneAxisSettings
      v-for="column in columns"
      :key="column.axisId"
      :controller="controller"
      :axis-id="column.axisId"
      :hovered="hoveredAxisId === column.axisId"
      :style="columnStyle(column)"
    />
  </div>
</template>

<script setup lang="ts">
  import type { ChartController, PaneGeometry } from '@363045841yyt/klinechart-core/controllers'
  import { computed } from 'vue'
  import PaneAxisSettings from './PaneAxisSettings.vue'

  const props = defineProps<{
    controller: ChartController | null
    /** 带子上界：普通带子是 Pane 顶，corner 带子是绘图区底。 */
    top: number
    /** 带子高度：普通带子是 Pane 高度，corner 带子是底部时间轴高度。 */
    height: number
    /** 本侧轴带宽度。 */
    width: number
    /** 本侧轴列，每条轴一个设置入口。 */
    columns: PaneGeometry['axisColumns']
    /** 指针当前所在轴；快捷按钮只跟随这一条轴。 */
    hoveredAxisId: string | null
  }>()

  /** 带子几何由布局数据给出，组件不再判断自己是不是最后一条。 */
  const bandStyle = computed(() => ({
    top: `${props.top}px`,
    width: `${props.width}px`,
    height: `${props.height}px`,
  }))

  /** 列几何只决定横向位置，纵向跟随带子高度。 */
  const columnStyle = (column: PaneGeometry['axisColumns'][number]) => ({
    left: `${column.left}px`,
    width: `${column.width}px`,
  })
</script>

<style scoped>
  .pane-axis-settings-layer {
    position: absolute;
    left: 0;
    z-index: 2;
    /* 设置层覆盖整列，只让入口本身接收指针，否则会吞掉绘图区交互。 */
    pointer-events: none;
  }
</style>
