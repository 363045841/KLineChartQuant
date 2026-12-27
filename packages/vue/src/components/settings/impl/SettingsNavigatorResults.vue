<!-- 设置导航搜索结果：展示匹配页面与设置项并支持键盘高亮。 -->
<template>
  <div class="settings-navigator__results" role="listbox" :aria-label="searchPlaceholder">
    <template v-if="results.length > 0">
      <button
        v-for="(result, index) in results"
        :key="settingsSearchResultKey(result)"
        type="button"
        class="settings-navigator__result"
        role="option"
        :aria-selected="index === activeResultIndex"
        @click="emit('select', result)"
        @pointerenter="emit('highlight', index)"
      >
        <span class="settings-navigator__result-path">
          {{ settingsSearchResultPath(result) }}
        </span>
        <span class="settings-navigator__result-label">
          {{ result.item ? result.item.label : result.page.label }}
        </span>
      </button>
    </template>
    <p v-else class="settings-empty settings-navigator__search-empty" role="status">
      {{ searchEmptyLabel }}
    </p>
  </div>
</template>

<script setup lang="ts">
  import type { SettingsPageId } from '../types.js'
  import {
    type SettingsSearchResult,
    settingsSearchResultKey,
    settingsSearchResultPath,
  } from './settingsSearch.js'

  defineProps<{
    results: readonly SettingsSearchResult<SettingsPageId>[]
    activeResultIndex: number
    searchPlaceholder: string
    searchEmptyLabel: string
  }>()
  const emit = defineEmits<{
    select: [result: SettingsSearchResult<SettingsPageId>]
    highlight: [index: number]
  }>()
</script>

<style scoped>
  .settings-navigator__results {
    display: grid;
    gap: var(--klc-space-2);
  }

  .settings-navigator__search-empty {
    text-align: center;
  }

  .settings-navigator__result {
    box-sizing: border-box;
    display: grid;
    gap: var(--klc-space-2);
    inline-size: 100%;
    padding: var(--klc-space-8) var(--settings-navigator-inline-inset);
    border: 0;
    border-radius: var(--klc-radius-md);
    background: transparent;
    color: var(--klc-color-ui-text);
    font: inherit;
    text-align: start;
    cursor: pointer;
  }

  .settings-navigator__result[aria-selected='true'] {
    background: var(--klc-color-ui-selected);
  }

  .settings-navigator__result:focus-visible {
    outline: 2px solid var(--klc-color-ui-focus);
    outline-offset: -2px;
  }

  .settings-navigator__result-path {
    color: var(--klc-color-ui-muted);
    font-size: var(--klc-text-11-font-size);
    line-height: var(--klc-text-12-line-height);
    overflow-wrap: anywhere;
  }

  .settings-navigator__result-label {
    font-size: var(--settings-navigator-item-font-size);
    line-height: var(--settings-navigator-item-line-height);
    overflow-wrap: anywhere;
  }
</style>
