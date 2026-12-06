<!-- 数字设置控件：只提交合法有限值，越界与空值保持当前草稿。 -->
<template>
  <input
    class="form-control settings-number"
    type="number"
    :aria-label="field.label"
    :value="numberValue"
    :min="field.min"
    :max="field.max"
    :step="field.step"
    @change="onChange"
  />
</template>

<script setup lang="ts">
  import '@vue-src/components/common/form/form-control.css'
  import '@vue-src/components/settings/impl/settings-controls.css'

  import type { SettingField } from '@363045841yyt/klinechart-core'
  import { computed } from 'vue'

  const props = defineProps<{ field: SettingField; value: unknown; drawing?: unknown }>()
  const emit = defineEmits<{ update: [value: unknown] }>()

  const numberValue = computed(() => (typeof props.value === 'number' ? props.value : 0))

  function onChange(event: Event): void {
    const input = event.target
    if (!(input instanceof HTMLInputElement)) return
    if (!input.validity.valid || !Number.isFinite(input.valueAsNumber)) {
      input.value = String(numberValue.value)
      return
    }
    emit('update', input.valueAsNumber)
  }
</script>
