<!-- 多行文本设置控件：live 用共享文本域，blur 提交时用原生 textarea。 -->
<template>
  <textarea
    v-if="field.commit === 'blur'"
    class="form-control settings-textarea"
    :value="String(value ?? '')"
    :placeholder="field.placeholder ?? ''"
    :aria-label="field.label"
    spellcheck="false"
    @change="emit('update', stringValue($event))"
  />
  <BaseTextarea
    v-else
    :model-value="String(value ?? '')"
    :placeholder="field.placeholder ?? ''"
    :aria-label="field.label"
    @update:model-value="emit('update', $event)"
  />
</template>

<script setup lang="ts">
  import '@vue-src/components/common/form/form-control.css'
  import '@vue-src/components/settings/impl/settings-controls.css'

  import type { SettingField } from '@363045841yyt/klinechart-core'
  import BaseTextarea from '@vue-src/components/common/form/BaseTextarea.vue'

  defineProps<{ field: SettingField; value: unknown; drawing?: unknown }>()
  const emit = defineEmits<{ update: [value: unknown] }>()

  function stringValue(event: Event): string {
    return (event.target as HTMLTextAreaElement).value
  }
</script>
