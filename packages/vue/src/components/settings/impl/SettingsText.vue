<!-- 文本设置控件：统一宽度由所在设置行或区块布局决定，失焦或回车时提交。 -->
<template>
  <BaseInput
    :model-value="String(value ?? '')"
    :type="field.secret ? 'password' : 'text'"
    :placeholder="field.placeholder ?? field.tooltip ?? ''"
    :aria-label="field.label"
    @update:model-value="emit('update', $event)"
  />
</template>

<script setup lang="ts">
  import type { SettingField } from '@363045841yyt/klinechart-core'
  import BaseInput from '@vue-src/components/common/form/BaseInput.vue'

  defineProps<{ field: SettingField; value: unknown }>()
  const emit = defineEmits<{ update: [value: unknown] }>()
</script>
