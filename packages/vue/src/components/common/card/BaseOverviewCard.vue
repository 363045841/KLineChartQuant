<!-- 概览卡片：统一首屏实体卡片的按钮语义、表面、hover/focus 与三段布局。 -->
<template>
  <button type="button" class="base-overview-card" @click="emit('select')">
    <span class="base-overview-card__top">
      <slot name="leading" />
      <slot name="trailing" />
    </span>
    <span class="base-overview-card__title"><slot name="title" /></span>
    <span class="base-overview-card__footer"><slot name="footer" /></span>
  </button>
</template>

<script setup lang="ts">
  const emit = defineEmits<{ select: [] }>()
</script>

<style scoped>
  .base-overview-card {
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    align-items: stretch;
    min-block-size: 158px;
    min-inline-size: 0;
    padding: var(--klc-space-16);
    border: 0;
    border-radius: var(--klc-radius-md);
    background: var(--klc-color-ui-card);
    color: var(--klc-color-ui-text);
    font: inherit;
    text-align: start;
    cursor: pointer;
    transition: background-color var(--klc-motion-dur-fast) var(--klc-motion-ease-standard);
  }

  .base-overview-card:hover {
    background: var(--klc-color-ui-hover);
  }

  .base-overview-card:focus-visible {
    outline: 2px solid var(--klc-color-ui-focus);
    outline-offset: -2px;
  }

  .base-overview-card__top {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: var(--klc-space-8);
    min-inline-size: 0;
  }

  .base-overview-card__title {
    margin-block-start: var(--klc-space-12);
    overflow: hidden;
    font-size: var(--klc-text-14-font-size);
    font-weight: var(--klc-font-weight-brand);
    line-height: var(--klc-text-14-line-height);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .base-overview-card__footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--klc-space-8);
    margin-block-start: auto;
    padding-block-start: var(--klc-space-12);
    color: var(--klc-color-ui-muted);
    font-size: var(--klc-text-12-font-size);
    line-height: var(--klc-text-12-line-height);
  }
</style>
