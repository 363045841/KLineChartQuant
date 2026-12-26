<!-- 布尔设置控件：勾选框在左、标签紧随；混合值展示半选态。 -->
<template>
  <BaseCheckbox
    :model-value="Boolean(value)"
    :disabled="field.disabled"
    :indeterminate="mixed"
    :aria-label="field.label"
    :title="field.tooltip"
    @update:model-value="emit('update', $event)"
  >
    {{ field.label }}
    <span v-if="mixed" class="settings-mixed">混合</span>
  </BaseCheckbox>
</template>

<script setup lang="ts">
  import type { SettingField } from '@363045841yyt/klinechart-core'
  import BaseCheckbox from '@vue-src/components/common/form/BaseCheckbox.vue'
  import '@vue-src/components/common/settings-item.css'

  defineProps<{ field: SettingField; value: unknown; mixed?: boolean }>()
  const emit = defineEmits<{ update: [value: unknown] }>()
</script>
