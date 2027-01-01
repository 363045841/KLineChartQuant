<!-- 设置总览中的新增 Provider 卡片：只触发创建入口，不承载业务状态。 -->
<template>
  <button type="button" class="provider-add-card" @click="emit('create')">
    <span class="provider-add-card__icon base-inset-surface">
      <IconPlus :size="18" aria-hidden="true" />
    </span>
    <span class="provider-add-card__title">{{ title }}</span>
    <span class="provider-add-card__hint">{{ hint }}</span>
  </button>
</template>

<script setup lang="ts">
  import '@vue-src/components/common/inset-surface.css'
  import { IconPlus } from '@vue-src/icons/index.js'

  defineProps<{
    /** 卡片主标题。 */
    title: string
    /** 卡片辅助说明。 */
    hint: string
  }>()
  const emit = defineEmits<{ create: [] }>()
</script>

<style scoped>
  .provider-add-card {
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: var(--klc-space-8);
    min-block-size: calc(var(--klc-space-160) - var(--klc-space-2));
    min-inline-size: 0;
    padding: var(--klc-space-16);
    border: 0;
    border-radius: var(--klc-radius-md);
    background: var(--klc-color-ui-card);
    color: var(--klc-color-ui-text);
    font: inherit;
    text-align: center;
    cursor: pointer;
    transition: background-color var(--klc-motion-dur-fast) var(--klc-motion-ease-standard);
  }

  .provider-add-card:hover {
    background: var(--klc-color-ui-hover);
  }

  .provider-add-card:focus-visible {
    outline: 2px solid var(--klc-color-ui-focus);
    outline-offset: -2px;
  }

  .provider-add-card__icon {
    display: inline-grid;
    place-items: center;
    inline-size: calc(var(--klc-space-32) + var(--klc-space-4));
    block-size: calc(var(--klc-space-32) + var(--klc-space-4));
    border-radius: calc(var(--klc-space-8) + var(--klc-space-2));
  }

  .provider-add-card__icon svg {
    inline-size: calc(var(--klc-space-16) + var(--klc-space-2));
    block-size: calc(var(--klc-space-16) + var(--klc-space-2));
  }

  .provider-add-card__title {
    font-size: var(--klc-text-14-font-size);
    font-weight: var(--klc-font-weight-brand);
    line-height: var(--klc-text-14-line-height);
  }

  .provider-add-card__hint {
    color: var(--klc-color-ui-muted);
    font-size: var(--klc-text-12-font-size);
    line-height: var(--klc-text-12-line-height);
  }
</style>
