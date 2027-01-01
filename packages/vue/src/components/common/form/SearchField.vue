<!--
  通用搜索输入框：统一搜索图标、输入控件、清空按钮与框内行尾操作。
  搜索框外框始终由所在列决定宽度；行内操作通过 actions 插槽放在外框右侧，不参与外部布局挤压。
  宽度、聚焦时机等布局与业务逻辑由调用方决定。
-->
<template>
  <div class="search-field" :class="[`search-field--${variant}`, { 'search-field--disabled': disabled }]">
    <span class="search-field__icon" aria-hidden="true">
      <IconSearch />
    </span>
    <input
      ref="inputRef"
      class="search-field__input"
      type="text"
      v-model="model"
      :placeholder="placeholder"
      :aria-label="ariaLabel"
      :autofocus="autofocus"
      :disabled="disabled"
      autocomplete="off"
      spellcheck="false"
    />
    <button
      v-if="model && !disabled"
      type="button"
      class="search-field__clear"
      aria-label="清空搜索"
      @click="clear"
    >
      <IconX aria-hidden="true" />
    </button>
    <span v-if="$slots.actions" class="search-field__actions"><slot name="actions" /></span>
  </div>
</template>

<script setup lang="ts">
  /** 受控搜索框：通过 v-model 读写值，清空与聚焦由组件内部处理。 */
  import { IconSearch, IconX } from '@vue-src/icons/index.js'
  import { useTemplateRef } from 'vue'

  withDefaults(
    defineProps<{
      /** 输入框占位文案 */
      placeholder?: string
      /** 输入框可访问名称 */
      ariaLabel?: string
      /** 挂载后是否自动聚焦内部输入框，供弹窗打开时聚焦搜索使用 */
      autofocus?: boolean
      /** 禁用态。 */
      disabled?: boolean
      /** 外观变体：default 为独立圆角框；flush 用于弹窗头部；compact 用于面板内嵌。 */
      variant?: 'default' | 'flush' | 'compact'
    }>(),
    {
      placeholder: '搜索',
      ariaLabel: '搜索',
      autofocus: false,
      disabled: false,
      variant: 'default',
    },
  )

  const model = defineModel<string>({ required: true })
  const inputRef = useTemplateRef<HTMLInputElement>('inputRef')

  /** 清空输入并回焦输入框 */
  function clear() {
    model.value = ''
    inputRef.value?.focus()
  }

  /** 聚焦输入框，供弹层展开等调用方主动触发 */
  function focus() {
    inputRef.value?.focus()
  }

  defineExpose({ focus })
</script>

<style scoped>
  .search-field {
    /* 高度契约：调用方可通过继承 --search-field-height 覆盖，变体只声明私有默认值。
       伸缩与宽度属于所在布局，由调用方决定，组件不自带 flex。 */
    --_search-field-default-height: var(--klc-density-default, 32px);
    box-sizing: border-box;
    display: flex;
    min-width: 0;
    align-items: center;
    gap: 6px;
    height: var(--search-field-height, var(--_search-field-default-height));
    padding: 0 var(--klc-space-12, 12px);
    border: 1px solid var(--search-field-border-color, var(--klc-color-ui-border));
    border-radius: var(--klc-radius-sm, 6px);
    background: var(--klc-color-ui-input-background);
  }

  /* 弹窗头部内嵌：去掉独立框与底色，铺满整行；横向内边距跟随弹窗内容左缘。 */
  .search-field--flush {
    --_search-field-default-height: 42px;
    padding: 0 var(--search-field-inset, var(--klc-space-12, 12px));
    border: 0;
    border-radius: 0;
    background: transparent;
  }

  /* 面板内嵌的紧凑搜索：24 行高 + 上下各 2 的余量，与 ReUI icon-xs 按钮的 24px 命中区同高。 */
  .search-field--compact {
    --_search-field-default-height: calc(
      var(--klc-density-compact, 24px) + var(--klc-space-4, 4px)
    );
    gap: var(--klc-space-4, 4px);
    padding: 0 calc(var(--klc-space-8, 8px) + var(--klc-space-2, 2px));
    border-radius: var(--klc-radius-md, 8px);
  }

  .search-field--compact .search-field__input {
    font-size: var(--klc-text-12-font-size, 12px);
  }

  .search-field:not(.search-field--flush):focus-within {
    border-color: var(--search-field-focus-border-color, var(--klc-color-ui-border-strong));
  }

  .search-field--disabled {
    opacity: 0.6;
  }

  .search-field__icon {
    flex: 0 0 auto;
    display: flex;
    align-items: center;
    color: var(--klc-color-ui-muted);
  }

  .search-field__icon svg {
    width: var(--search-field-icon-size, 15px);
    height: var(--search-field-icon-size, 15px);
  }

  .search-field__input {
    flex: 1 1 0;
    min-width: 0;
    border: none;
    outline: none;
    background: transparent;
    color: var(--klc-color-ui-text);
    font: inherit;
    font-size: 13px;
    line-height: 1;
  }

  .search-field__clear {
    --search-field-clear-background: transparent;
    --search-field-clear-color: var(--klc-color-ui-muted);

    flex: 0 0 auto;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 20px;
    height: 20px;
    padding: 0;
    border: none;
    border-radius: 4px;
    background: var(--search-field-clear-background);
    color: var(--search-field-clear-color);
    cursor: pointer;
  }

  @media (hover: hover) and (pointer: fine) {
    .search-field__clear:hover {
      background: var(--search-field-clear-hover-bg, var(--klc-color-ui-hover));
      color: var(--search-field-clear-hover-color, var(--klc-color-ui-text));
    }
  }

  .search-field__clear:focus-visible {
    outline: 2px solid var(--klc-color-ui-focus);
    outline-offset: 1px;
  }

  .search-field__clear svg {
    width: var(--search-field-clear-icon-size, 13px);
    height: var(--search-field-clear-icon-size, 13px);
  }

  .search-field__actions {
    display: inline-flex;
    flex: 0 0 auto;
    align-items: center;
    gap: var(--klc-space-4, 4px);
  }

  .search-field__actions:empty {
    display: none;
  }
</style>
