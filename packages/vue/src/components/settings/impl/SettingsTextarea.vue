<!-- 多行文本设置控件：统一走共享文本域，失焦时提交。 -->
<template>
  <BaseTextarea
    class="settings-textarea"
    :model-value="String(value ?? '')"
    :placeholder="field.placeholder ?? ''"
    :aria-label="field.label"
    spellcheck="false"
    @update:model-value="emit('update', $event)"
  />
</template>

<script setup lang="ts">
  import '@vue-src/components/settings/impl/settings-controls.css'

  import type { SettingField } from '@363045841yyt/klinechart-core'
  import BaseTextarea from '@vue-src/components/common/form/BaseTextarea.vue'

  defineProps<{ field: SettingField; value: unknown }>()
  const emit = defineEmits<{ update: [value: unknown] }>()
</script>
