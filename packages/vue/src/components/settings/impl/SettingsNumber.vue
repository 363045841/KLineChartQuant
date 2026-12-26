<!-- 数字设置控件：复用共享输入外观，只负责数值提交与原生步进箭头的去除。 -->
<template>
  <BaseInput
    ref="input"
    class="settings-number"
    type="number"
    :aria-label="label"
    :min="field?.min"
    :max="field?.max"
    :step="step"
    :model-value="numberText"
    @update:model-value="onCommit"
  />
</template>

<script setup lang="ts">
  import type { SettingField } from '@363045841yyt/klinechart-core'
  import BaseInput from '@vue-src/components/common/form/BaseInput.vue'
  import { computed, useTemplateRef } from 'vue'

  const props = defineProps<{
    field?: SettingField
    value: unknown
    /** 复合编辑器直接传入约束时无需伪造字段。 */
    label?: string
    step?: number | 'any'
  }>()

  const emit = defineEmits<{ update: [value: number] }>()

  const input = useTemplateRef<InstanceType<typeof BaseInput>>('input')

  const label = computed(() => props.label ?? props.field?.label ?? '')
  const step = computed(() => props.step ?? props.field?.step ?? 'any')
  const numberText = computed(() => (typeof props.value === 'number' ? String(props.value) : ''))

  /** 只提交合法数值；原生校验（min/max/step）失败时恢复到显示，不写回模型。 */
  function onCommit(text: string): void {
    const value = Number(text)
    if (text.trim().length === 0 || !Number.isFinite(value) || !input.value?.isValid()) {
      input.value?.reset()
      return
    }
    emit('update', value)
  }
</script>

<style scoped>
  .settings-number {
    appearance: textfield;
    -moz-appearance: textfield;
  }

  .settings-number::-webkit-inner-spin-button,
  .settings-number::-webkit-outer-spin-button {
    -webkit-appearance: none;
    margin: 0;
  }
</style>
