<!-- 统一字段排版与可访问关联：默认插槽把 controlAttrs 绑定到实际表单控件。 -->
<template>
  <div class="base-field">
    <div class="base-field__label-row">
      <label class="form-label" :for="id">{{ label }}</label>
      <slot name="label-action" />
    </div>
    <slot :controlAttrs="controlAttrs" />
    <span v-if="hint" :id="hintId" class="base-field__hint">{{ hint }}</span>
    <span v-if="error" :id="errorId" class="base-field__error" role="alert">{{ error }}</span>
  </div>
</template>

<script setup lang="ts">
  import { computed, useId } from 'vue'
  import './form-label.css'

  const props = defineProps<{ label: string; hint?: string; error?: string }>()

  type FieldControlAttrs = {
    id: string
    'aria-describedby': string | undefined
    'aria-invalid': true | undefined
  }

  // 默认插槽契约显式声明，消费方直接拿到与控件关联所需的属性。
  defineSlots<{
    default(props: { controlAttrs: FieldControlAttrs }): unknown
    'label-action'(): unknown
  }>()

  const id = useId()
  const hintId = `${id}-hint`
  const errorId = `${id}-error`
  const controlAttrs = computed<FieldControlAttrs>(() => ({
    id,
    'aria-describedby':
      [props.hint && hintId, props.error && errorId].filter(Boolean).join(' ') || undefined,
    'aria-invalid': props.error ? true : undefined,
  }))
</script>

<style scoped>
  .base-field {
    display: flex;
    flex-direction: column;
    gap: var(--klc-space-8);
    min-inline-size: 0;
  }

  .base-field__label-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--klc-space-4) var(--klc-space-8);
    min-inline-size: 0;
  }

  .base-field__hint {
    color: var(--klc-color-ui-muted);
    font-size: var(--klc-text-12-font-size);
    line-height: var(--klc-text-12-line-height);
  }

  .base-field__error {
    color: var(--klc-color-ui-danger-text);
    font-size: var(--klc-text-12-font-size);
    line-height: var(--klc-text-12-line-height);
  }
</style>
