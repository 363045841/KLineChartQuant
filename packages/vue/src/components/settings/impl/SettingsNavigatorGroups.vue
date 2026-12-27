<!-- 设置导航分组目录：按分组渲染页面入口并标记当前页面。 -->
<template>
  <div
    v-for="group in groups"
    :key="group.id"
    class="settings-navigator__group"
    :data-group="group.id"
  >
    <h3 class="settings-group-title">{{ group.label }}</h3>
    <button
      v-for="entry in group.pages"
      :key="entry.id"
      type="button"
      class="settings-navigator__link"
      :aria-current="entry.id === activePageId ? 'page' : undefined"
      :aria-controls="activePageId ? panelId : undefined"
      @click="emit('select', entry.id)"
    >
      <component
        :is="entry.icon"
        class="settings-navigator__link-icon klc-icon--mono"
        aria-hidden="true"
      />
      <span>{{ entry.label }}</span>
    </button>
  </div>
</template>

<script setup lang="ts">
  import type { SettingsGroup, SettingsPageId } from '../types.js'

  defineProps<{
    groups: readonly SettingsGroup<SettingsPageId>[]
    activePageId: SettingsPageId | null
    panelId: string
  }>()
  const emit = defineEmits<{ select: [page: SettingsPageId] }>()
</script>

<style scoped>
  .settings-navigator__group {
    --settings-group-accent: var(--klc-color-ui-text);

    display: grid;
    gap: var(--klc-space-2);
  }

  .settings-navigator__group[data-group='market'] {
    --settings-group-accent: var(--klc-color-time-share-price-line);
  }

  .settings-navigator__group[data-group='agent'] {
    --settings-group-accent: var(--klc-color-avwap-line);
  }

  .settings-navigator__group[data-group='appearance'] {
    --settings-group-accent: var(--klc-color-time-share-avg-line);
  }

  .settings-navigator__group[data-group='chart'] {
    --settings-group-accent: var(--klc-color-palette-i3);
  }

  .settings-navigator__group[data-group='experiment'] {
    --settings-group-accent: var(--klc-color-palette-i5);
  }

  .settings-navigator__group[data-group='about'] {
    --settings-group-accent: var(--klc-color-ui-muted);
  }

  .settings-navigator__group + .settings-navigator__group {
    margin-block-start: var(--klc-space-12);
  }

  .settings-navigator__link {
    box-sizing: border-box;
    display: flex;
    align-items: center;
    gap: var(--klc-space-8);
    inline-size: 100%;
    min-block-size: var(--settings-navigator-link-block-size);
    padding: var(--klc-space-4) var(--settings-navigator-inline-inset);
    border: 0;
    border-radius: var(--klc-radius-md);
    background: transparent;
    color: var(--klc-color-ui-text);
    font: inherit;
    font-size: var(--settings-navigator-item-font-size);
    line-height: var(--settings-navigator-item-line-height);
    text-align: start;
    overflow-wrap: anywhere;
    cursor: pointer;
  }

  .settings-navigator__link-icon {
    color: var(--klc-color-ui-muted);
  }

  .settings-navigator__link:hover .settings-navigator__link-icon,
  .settings-navigator__link:focus-visible .settings-navigator__link-icon {
    color: var(--klc-color-ui-text);
  }

  .settings-navigator__link[aria-current='page'] .settings-navigator__link-icon {
    color: var(--settings-group-accent);
  }

  .settings-navigator__link:hover {
    background: var(--klc-color-ui-hover);
  }

  .settings-navigator__link[aria-current='page'] {
    background: var(--klc-color-ui-selected);
    font-weight: var(--klc-font-weight-ui);
  }

  .settings-navigator__link:focus-visible {
    outline: 2px solid var(--klc-color-ui-focus);
    outline-offset: -2px;
  }
</style>
