<!-- 通用 Navigator 搜索结果列表：结果路径来自公共搜索实现，支持键盘高亮。 -->
<template>
  <div class="navigator-results" role="listbox" :aria-label="searchPlaceholder">
    <template v-if="results.length > 0">
      <button
        v-for="(result, index) in results"
        :key="navigatorSearchResultKey(result)"
        type="button"
        class="navigator-results__item"
        role="option"
        :aria-selected="index === activeResultIndex"
        @click="emit('select', result)"
        @pointerenter="emit('highlight', index)"
      >
        <span class="navigator-results__path">
          {{ navigatorSearchResultPath(result) }}
        </span>
        <span class="navigator-results__label">
          {{ result.item ? result.item.label : result.page.label }}
        </span>
      </button>
    </template>
    <p v-else class="navigator-results__empty" role="status">{{ searchEmptyLabel }}</p>
  </div>
</template>

<script setup lang="ts">
  import type { NavigatorSearchResult } from './types.js'
  import {
    navigatorSearchResultKey,
    navigatorSearchResultPath,
  } from './impl/navigatorSearch.js'

  defineProps<{
    results: readonly NavigatorSearchResult[]
    activeResultIndex: number
    searchPlaceholder: string
    searchEmptyLabel: string
  }>()
  const emit = defineEmits<{
    select: [result: NavigatorSearchResult]
    highlight: [index: number]
  }>()
</script>

<style scoped>
  .navigator-results {
    display: grid;
    gap: var(--klc-space-2);
  }

  .navigator-results__empty {
    margin: 0;
    padding-block: var(--klc-space-8);
    color: var(--klc-color-ui-muted);
    font-size: var(--klc-text-12-font-size);
    line-height: var(--klc-text-12-line-height);
    text-align: center;
  }

  .navigator-results__item {
    box-sizing: border-box;
    display: grid;
    gap: var(--klc-space-2);
    inline-size: 100%;
    padding: var(--klc-space-8) var(--navigator-item-inline-inset);
    border: 0;
    border-radius: var(--klc-radius-md);
    background: transparent;
    color: var(--klc-color-ui-text);
    font: inherit;
    text-align: start;
    cursor: pointer;
  }

  .navigator-results__item[aria-selected='true'] {
    background: var(--klc-color-ui-selected);
  }

  .navigator-results__item:focus-visible {
    outline: 2px solid var(--klc-color-ui-focus);
    outline-offset: -2px;
  }

  .navigator-results__path {
    color: var(--klc-color-ui-muted);
    font-size: var(--klc-text-11-font-size);
    line-height: var(--klc-text-12-line-height);
    overflow-wrap: anywhere;
  }

  .navigator-results__label {
    font-size: var(--navigator-item-font-size);
    line-height: var(--navigator-item-line-height);
    overflow-wrap: anywhere;
  }
</style>
