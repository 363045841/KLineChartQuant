<!-- 布尔设置控件：只把字段值与 ToggleSwitch 对齐。 -->
<template>
  <ToggleSwitch
    :model-value="Boolean(value)"
    :label="field.label"
    @update:model-value="emit('update', $event)"
  />
</template>

<script setup lang="ts">
  import type { SettingField } from '@363045841yyt/klinechart-core'
  import ToggleSwitch from '@vue-src/components/common/form/ToggleSwitch.vue'

  defineProps<{ field: SettingField; value: unknown; drawing?: unknown }>()
  const emit = defineEmits<{ update: [value: unknown] }>()
</script>
