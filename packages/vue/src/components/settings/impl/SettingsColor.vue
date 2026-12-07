<!-- 颜色设置控件：颜色选择器只消费 CSS 颜色字符串。 -->
<template>
  <ColorPicker
    :model-value="colorValue"
    :label="field.label"
    @update:model-value="emit('update', $event)"
  />
</template>

<script setup lang="ts">
  import type { SettingField } from '@363045841yyt/klinechart-core'
  import type { DrawingObject } from '@363045841yyt/klinechart-core/controllers'
  import ColorPicker from '@vue-src/components/color/impl/ColorPicker.vue'
  import { computed } from 'vue'

  const props = defineProps<{ field: SettingField; value: unknown; drawing?: DrawingObject }>()
  const emit = defineEmits<{ update: [value: unknown] }>()

  /** 未显式设置的颜色继承描边色；没有图形上下文时才使用中性占位。 */
  const colorValue = computed(() => {
    if (typeof props.value === 'string' && props.value.length > 0) return props.value
    return props.drawing?.style.stroke ?? 'var(--klc-color-ui-muted)'
  })
</script>
