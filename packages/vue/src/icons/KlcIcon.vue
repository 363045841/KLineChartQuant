<!-- 按名称渲染 KCQ Hairline Precision 图标；尺寸通过显式 size 契约传给图标组件。 -->
<template>
  <component :is="resolvedComponent" v-if="resolvedComponent" v-bind="$attrs" :size="size" />
</template>

<script setup lang="ts">
  import { computed } from 'vue'
  import { getKlcIconComponent } from './impl/registry.js'

  defineOptions({ inheritAttrs: false })

  const props = defineProps<{
    /** 注册在 Core `KLC_ICON_SPECS` 中的图标 ID。 */
    name: string
    /** 可选显式尺寸像素值；未传时使用图标原始网格尺寸。 */
    size?: number
  }>()

  const resolvedComponent = computed(() => getKlcIconComponent(props.name))
</script>
