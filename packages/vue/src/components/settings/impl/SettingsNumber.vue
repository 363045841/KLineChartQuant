<!-- 数字设置控件：共享输入框 + 数字校验；空值、越界或原生校验失败时回滚当前值。 -->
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
  import '@vue-src/components/settings/impl/settings-controls.css'

  import type { SettingField } from '@363045841yyt/klinechart-core'
  import BaseInput from '@vue-src/components/common/form/BaseInput.vue'
  import { computed, useTemplateRef } from 'vue'

  const props = defineProps<{
    field?: SettingField
    value: unknown
    /** 复合编辑器直接传控件契约，不必伪造字段。 */
    label?: string
    step?: number | 'any'
  }>()

  const emit = defineEmits<{ update: [value: number] }>()

  const input = useTemplateRef<InstanceType<typeof BaseInput>>('input')

  const label = computed(() => props.label ?? props.field?.label ?? '')
  const step = computed(() => props.step ?? props.field?.step ?? 'any')
  const numberText = computed(() => (typeof props.value === 'number' ? String(props.value) : ''))

  /** 只提交合法有限值；原生校验（min/max/step）失败时恢复显示，不写入模型。 */
  function onCommit(text: string): void {
    const value = Number(text)
    if (text.trim().length === 0 || !Number.isFinite(value) || !input.value?.isValid()) {
      input.value?.reset()
      return
    }
    emit('update', value)
  }
</script>
