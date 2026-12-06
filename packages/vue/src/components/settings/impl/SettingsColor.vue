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
  import ColorPicker from '@vue-src/components/color/impl/ColorPicker.vue'
  import { computed } from 'vue'

  const props = defineProps<{ field: SettingField; value: unknown; drawing?: unknown }>()
  const emit = defineEmits<{ update: [value: unknown] }>()

  const colorValue = computed(() =>
    typeof props.value === 'string' && props.value.length > 0
      ? props.value
      : 'var(--klc-color-ui-muted)',
  )
</script>
