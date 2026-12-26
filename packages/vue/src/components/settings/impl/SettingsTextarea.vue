<!-- 多行文本设置控件：位于区块体时使用文本域默认全宽，失焦提交。 -->
<template>
  <BaseTextarea
    :model-value="String(value ?? '')"
    :placeholder="field.placeholder ?? ''"
    :aria-label="field.label"
    spellcheck="false"
    @update:model-value="emit('update', $event)"
  />
</template>

<script setup lang="ts">
  import type { SettingField } from '@363045841yyt/klinechart-core'
  import BaseTextarea from '@vue-src/components/common/form/BaseTextarea.vue'

  defineProps<{ field: SettingField; value: unknown }>()
  const emit = defineEmits<{ update: [value: unknown] }>()
</script>
