<!-- 文本设置控件：live 用共享输入框，blur 提交时用原生输入以 change 为边界。 -->
<template>
  <input
    v-if="field.commit === 'blur'"
    class="form-control settings-text"
    :type="field.secret ? 'password' : 'text'"
    :value="String(value ?? '')"
    :placeholder="field.placeholder ?? ''"
    :aria-label="field.label"
    autocomplete="off"
    spellcheck="false"
    @change="emit('update', stringValue($event))"
  />
  <BaseInput
    v-else
    :model-value="String(value ?? '')"
    :type="field.secret ? 'password' : 'text'"
    :placeholder="field.placeholder ?? field.tooltip ?? ''"
    :aria-label="field.label"
    @update:model-value="emit('update', $event)"
  />
</template>

<script setup lang="ts">
  import '@vue-src/components/common/form/form-control.css'
  import '@vue-src/components/settings/impl/settings-controls.css'

  import type { SettingField } from '@363045841yyt/klinechart-core'
  import BaseInput from '@vue-src/components/common/form/BaseInput.vue'

  defineProps<{ field: SettingField; value: unknown; drawing?: unknown }>()
  const emit = defineEmits<{ update: [value: unknown] }>()

  function stringValue(event: Event): string {
    return (event.target as HTMLInputElement).value
  }
</script>
