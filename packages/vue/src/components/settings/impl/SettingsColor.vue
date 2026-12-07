<!-- 颜色设置控件：颜色选择器只消费 CSS 颜色字符串。 -->
<template>
  <ColorPicker
    :model-value="colorValue"
    :label="field.label"
    @update:model-value="emit('update', $event)"
  />
</template>

<script setup lang="ts">
  import { scriptColorTokenCssVar, type SettingField } from '@363045841yyt/klinechart-core'
  import type { DrawingObject } from '@363045841yyt/klinechart-core/controllers'
  import ColorPicker from '@vue-src/components/color/impl/ColorPicker.vue'
  import { computed } from 'vue'

  const props = defineProps<{ field: SettingField; value: unknown; drawing?: DrawingObject }>()
  const emit = defineEmits<{ update: [value: unknown] }>()

  /** 未显式设置的颜色继承描边色；Token 颜色映射成主题 CSS 变量后交给取色器预览。 */
  const colorValue = computed(() => {
    if (typeof props.value === 'string') {
      const tokenVar = scriptColorTokenCssVar(props.value)
      if (tokenVar !== null) return tokenVar
      if (props.value.length > 0) return props.value
    }
    return props.drawing?.style.stroke ?? 'var(--klc-color-ui-muted)'
  })
</script>
