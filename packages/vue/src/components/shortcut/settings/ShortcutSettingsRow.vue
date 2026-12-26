<!--
  快捷键设置的单行：命令图标与名称 + 录入控件 + 清除按钮。
  键盘录入与冲突处理由父级 ShortcutSettings 负责，本组件只负责展示与转发事件。
-->
<template>
  <div class="settings-list__row shortcut-settings__row">
    <div class="shortcut-settings__label">
      <span class="shortcut-settings__icon">
        <component :is="icon" v-if="icon" aria-hidden="true" />
      </span>
      <span class="settings-list__title">{{ title.zh }}</span>
    </div>

    <button
      type="button"
      class="shortcut-settings__capture"
      :class="{ 'is-capturing': capturing }"
      :data-shortcut-id="id"
      :aria-label="`${title.zh}快捷键`"
      :title="`设置${title.zh}快捷键`"
      @click="emit('begin')"
      @keydown="emit('keydown', $event)"
      @blur="emit('blur')"
    >
      <span v-if="capturing" class="shortcut-settings__placeholder">按下组合键</span>
      <ShortcutKeys v-else-if="value" :shortcut="value" />
      <span v-else class="shortcut-settings__placeholder">设置快捷键</span>
    </button>

    <button
      v-if="value"
      type="button"
      class="shortcut-settings__clear"
      :aria-label="`清除${title.zh}快捷键`"
      title="清除快捷键"
      @click="emit('clear')"
    >
      <IconTablerX aria-hidden="true" />
    </button>
  </div>
</template>

<script setup lang="ts">
  import type { CommandTitle } from '@363045841yyt/klinechart-core'
  import ShortcutKeys from '@vue-src/components/common/ShortcutKeys.vue'
  import { IconX as IconTablerX } from '@vue-src/icons/index.js'
  import type { Component } from 'vue'

  defineProps<{
    /** 命令 id，作为录入按钮的定位标识。 */
    id: string
    /** 命令双语标题。 */
    title: CommandTitle
    /** 当前快捷键展示串；空串表示未设置。 */
    value: string
    /** 是否处于录入态。 */
    capturing: boolean
    /** 命令功能图标；未登记时为 null。 */
    icon: Component | null
  }>()

  const emit = defineEmits<{
    /** 点击进入录入态。 */
    begin: []
    /** 录入态下的按键事件。 */
    keydown: [event: KeyboardEvent]
    /** 失焦退出录入态。 */
    blur: []
    /** 清除当前快捷键。 */
    clear: []
  }>()
</script>

<style scoped>
  .shortcut-settings__row {
    --shortcut-icon-slot-size: calc(var(--klc-space-16) + var(--klc-space-4));
    --shortcut-icon-size: calc(var(--klc-space-16) + var(--klc-space-2));
    --shortcut-capture-inline-size: calc(
      var(--klc-space-160) - var(--klc-space-16) - var(--klc-space-4)
    );
    --shortcut-clear-size: calc(var(--klc-space-24) + var(--klc-space-4));
    --shortcut-clear-icon-size: calc(var(--klc-space-12) + var(--klc-space-2));
  }

  .shortcut-settings__label {
    display: flex;
    flex: 1 1 auto;
    align-items: center;
    gap: var(--klc-space-8);
    min-inline-size: 0;
  }

  .shortcut-settings__icon {
    display: inline-flex;
    flex: 0 0 var(--shortcut-icon-slot-size);
    align-items: center;
    justify-content: center;
    inline-size: var(--shortcut-icon-slot-size);
    color: var(--klc-color-ui-muted);
  }

  .shortcut-settings__icon svg {
    inline-size: var(--shortcut-icon-size);
    block-size: var(--shortcut-icon-size);
  }

  .shortcut-settings__capture {
    display: inline-flex;
    flex: 0 0 var(--shortcut-capture-inline-size);
    align-items: center;
    justify-content: center;
    min-block-size: var(--klc-density-default);
    padding: 0;
    border: 0;
    background: transparent;
    color: inherit;
    cursor: pointer;
  }

  .shortcut-settings__capture:focus-visible {
    outline: 2px solid var(--klc-color-ui-focus);
    outline-offset: 2px;
  }

  /* 录入态是临时交互态：虚线强调边框 + 轻强调底，文字回到正文色保证可读。 */
  .shortcut-settings__capture.is-capturing {
    padding: var(--klc-space-4) var(--klc-space-8);
    border: 1px dashed var(--klc-color-ui-accent);
    border-radius: var(--klc-radius-sm);
    background: var(--klc-color-ui-highlight);
    color: var(--klc-color-ui-text);
  }

  .shortcut-settings__placeholder {
    color: var(--klc-color-ui-muted);
    font-size: var(--klc-text-12-font-size);
  }

  .shortcut-settings__clear {
    display: inline-flex;
    flex: 0 0 var(--shortcut-clear-size);
    align-items: center;
    justify-content: center;
    inline-size: var(--shortcut-clear-size);
    block-size: var(--shortcut-clear-size);
    padding: 0;
    border: 0;
    border-radius: var(--klc-radius-sm);
    background: transparent;
    color: var(--klc-color-ui-muted);
    cursor: pointer;
  }

  .shortcut-settings__clear:hover {
    background: var(--klc-color-ui-hover);
    color: var(--klc-color-ui-text);
  }

  .shortcut-settings__clear svg {
    inline-size: var(--shortcut-clear-icon-size);
    block-size: var(--shortcut-clear-icon-size);
  }
</style>
