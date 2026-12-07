<!-- 声明式 KCQ Hairline Precision 图标组件：按 ID 渲染原生 1:1 物理像素网格 SVG。 -->
<template>
  <component :is="resolvedComponent" v-if="resolvedComponent" v-bind="$attrs" :style="sizeStyle" />
</template>

<script setup lang="ts">
  import { computed } from 'vue'
  import { getKlcIconComponent } from './index.js'

  defineOptions({ inheritAttrs: false })

  const props = defineProps<{
    /** 注册在 Core `KLC_ICON_SPECS` 中的图标 ID。 */
    name: string
    /** 可选显式物理像素尺寸覆盖；未传时严格按图标原生网格（12/18/24px）1:1 渲染。 */
    size?: number
  }>()

  const resolvedComponent = computed(() => getKlcIconComponent(props.name))
  const sizeStyle = computed(() =>
    props.size !== undefined ? { width: `${props.size}px`, height: `${props.size}px` } : undefined,
  )
</script>
