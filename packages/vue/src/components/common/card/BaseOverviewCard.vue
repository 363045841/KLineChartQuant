<!-- 概览卡片：统一首屏实体卡片的按钮语义、表面、hover/focus 与三段布局；可选操作区与主按钮分离。 -->
<template>
  <div v-if="withActions" class="base-overview-card base-overview-card--actions">
    <button type="button" class="base-overview-card__select" @click="emit('select')">
      <span class="base-overview-card__top">
        <slot name="leading" />
        <slot name="trailing" />
      </span>
      <span class="base-overview-card__title"><slot name="title" /></span>
      <span class="base-overview-card__footer"><slot name="footer" /></span>
    </button>
    <div class="base-overview-card__actions"><slot name="actions" /></div>
  </div>
  <button v-else type="button" class="base-overview-card" @click="emit('select')">
    <span class="base-overview-card__top">
      <slot name="leading" />
      <slot name="trailing" />
    </span>
    <span class="base-overview-card__title"><slot name="title" /></span>
    <span class="base-overview-card__footer"><slot name="footer" /></span>
  </button>
</template>

<script setup lang="ts">
  withDefaults(
    defineProps<{
      /** 是否渲染独立操作区；操作按钮与卡片主按钮必须是兄弟节点，避免嵌套交互元素。 */
      withActions?: boolean
    }>(),
    { withActions: false },
  )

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

  .base-overview-card--actions {
    padding: 0;
    cursor: default;
  }

  .base-overview-card__select {
    box-sizing: border-box;
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    align-items: stretch;
    min-inline-size: 0;
    padding: var(--klc-space-16);
    border: 0;
    border-radius: var(--klc-radius-md);
    background: transparent;
    color: inherit;
    font: inherit;
    text-align: start;
    cursor: pointer;
  }

  .base-overview-card__select:focus-visible {
    outline: 2px solid var(--klc-color-ui-focus);
    outline-offset: -2px;
  }

  .base-overview-card__actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: flex-end;
    gap: var(--klc-space-8);
    padding-inline: var(--klc-space-16);
    padding-block-end: var(--klc-space-12);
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
