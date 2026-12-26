<!--
  共享复选框：原生 checkbox 提供状态、键盘与表单语义；视觉只画勾选框，标签紧邻其右。
  - v-model 直接绑定模型，不维护本地副本；
  - class/style 留在 label 根元素，其余原生 input 属性透传到 input；
  - indeterminate 走原生 DOM 属性，不改变 v-model 的布尔值。
-->
<template>
  <label
    class="base-checkbox"
    :class="[attrs.class, { 'is-disabled': disabled }]"
    :style="attrs.style"
  >
    <input
      ref="input"
      v-bind="inputAttrs"
      type="checkbox"
      v-model="model"
      :disabled="disabled"
    />
    <span class="base-checkbox__box" aria-hidden="true">
      <IconMinus v-if="indeterminate" class="base-checkbox__mark" />
      <IconCheck v-else-if="model" class="base-checkbox__mark" />
    </span>
    <span v-if="$slots.default" class="base-checkbox__label">
      <slot />
    </span>
  </label>
</template>

<script setup lang="ts">
  import { IconCheck, IconMinus } from '@vue-src/icons/index.js'
  import { computed, useAttrs, useTemplateRef, watchEffect } from 'vue'

  defineOptions({ inheritAttrs: false })

  const props = withDefaults(
    defineProps<{
      /** 禁用态。 */
      disabled?: boolean
      /** 半选态：使用原生 indeterminate 属性。 */
      indeterminate?: boolean
    }>(),
    { disabled: false, indeterminate: false },
  )

  const model = defineModel<boolean>({ required: true })
  const attrs = useAttrs()
  const input = useTemplateRef<HTMLInputElement>('input')
  const inputAttrs = computed(() => {
    const { class: _class, style: _style, ...rest } = attrs
    return rest
  })

  // indeterminate 只能写在 DOM 属性上，v-model 不会同步它。
  watchEffect(() => {
    if (input.value) input.value.indeterminate = props.indeterminate
  })
</script>

<style scoped>
  .base-checkbox {
    --_base-checkbox-box-size: 16px;

    position: relative;
    box-sizing: border-box;
    display: inline-flex;
    align-items: center;
    gap: var(--klc-space-8, 8px);
    inline-size: fit-content;
    max-inline-size: 100%;
    min-block-size: var(--klc-density-default, 32px);
    padding-block: var(--klc-space-8, 8px);
    color: var(--klc-color-ui-text);
    font-size: var(--klc-text-12-font-size, 12px);
    line-height: var(--klc-text-12-line-height, 16px);
    cursor: pointer;
  }

  .base-checkbox.is-disabled {
    cursor: default;
    opacity: 0.55;
  }

  /* 原生 input 只保留语义与键盘焦点，点击标签文字由 label 关联切换，不再铺满整行。 */
  .base-checkbox input {
    position: absolute;
    inset-block-start: 50%;
    inset-inline-start: 0;
    width: var(--_base-checkbox-box-size);
    height: var(--_base-checkbox-box-size);
    margin: 0;
    translate: 0 -50%;
    opacity: 0;
    cursor: inherit;
  }

  .base-checkbox:has(input:focus-visible) {
    border-radius: var(--klc-radius-xs, 4px);
    outline: 2px solid var(--klc-color-ui-focus);
    outline-offset: 2px;
  }

  .base-checkbox__box {
    box-sizing: border-box;
    display: inline-grid;
    flex: 0 0 auto;
    place-items: center;
    width: var(--_base-checkbox-box-size);
    height: var(--_base-checkbox-box-size);
    border: 1.5px solid var(--klc-color-ui-border-strong);
    border-radius: var(--klc-radius-xs, 4px);
    background: var(--klc-color-ui-input);
    color: var(--klc-color-ui-on-active);
    transition:
      background-color var(--klc-motion-dur-fast) var(--klc-motion-ease-standard),
      border-color var(--klc-motion-dur-fast) var(--klc-motion-ease-standard);
  }

  .base-checkbox input:checked + .base-checkbox__box,
  .base-checkbox input:indeterminate + .base-checkbox__box {
    border-color: var(--klc-color-ui-active);
    background: var(--klc-color-ui-active);
  }

  .base-checkbox__mark {
    width: 12px;
    height: 12px;
  }

  .base-checkbox__label {
    flex: 0 1 auto;
    min-inline-size: 0;
    overflow-wrap: anywhere;
  }

  @media (hover: hover) and (pointer: fine) {
    .base-checkbox:hover:not(.is-disabled) input:not(:checked):not(:indeterminate) + .base-checkbox__box {
      border-color: var(--klc-color-ui-text);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .base-checkbox__box {
      transition: none;
    }
  }
</style>
