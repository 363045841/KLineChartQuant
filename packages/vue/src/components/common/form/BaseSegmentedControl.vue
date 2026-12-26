<!-- 共享分段单选控件：少量选项内单选，始终单行展示，当前项由 aria-pressed 表达。 -->
<template>
  <div class="base-segmented-control" role="group">
    <BaseButton
      v-for="option in options"
      :key="option.value"
      variant="chip"
      :aria-pressed="option.value === model"
      :disabled="disabled"
      @click="select(option.value)"
    >
      {{ option.label }}
    </BaseButton>
  </div>
</template>

<script setup lang="ts" generic="T extends string">
  import BaseButton from '@vue-src/components/common/button/BaseButton.vue'

  const props = withDefaults(
    defineProps<{
      /** 候选项；value 保留调用方的联合类型。 */
      options: readonly { value: T; label: string }[]
      /** 禁用整组选项。 */
      disabled?: boolean
    }>(),
    { disabled: false },
  )

  const model = defineModel<T>({ required: true })

  /** 当前值写入唯一模型，选中态与派发保持同源。 */
  function select(value: T): void {
    if (props.disabled) return
    model.value = value
  }
</script>

<style scoped>
  .base-segmented-control {
    display: inline-flex;
    flex-wrap: nowrap;
    align-items: center;
    gap: var(--klc-space-4, 4px);
    min-inline-size: 0;
  }
</style>
