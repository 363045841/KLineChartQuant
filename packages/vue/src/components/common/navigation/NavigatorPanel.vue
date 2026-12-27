<!-- 通用 Navigator 面板：固定搜索框、目录或搜索结果，以及覆盖滚动容器。 -->
<template>
  <nav ref="root" class="navigator-panel" tabindex="-1" :aria-label="title">
    <div class="navigator-panel__search" @keydown="onKeydown">
      <SearchField
        v-model="query"
        variant="compact"
        :placeholder="searchPlaceholder"
        :aria-label="searchPlaceholder"
      />
    </div>

    <OverlayScrollArea class="navigator-panel__scroll">
      <div class="navigator-panel__body">
        <NavigatorGroups
          v-if="!hasQuery"
          :groups="groups"
          :active-page-id="activePageId"
          :panel-id="panelId"
          @select="selectPage"
        />
        <NavigatorResults
          v-else
          :results="results"
          :active-result-index="activeResultIndex"
          :search-placeholder="searchPlaceholder"
          :search-empty-label="searchEmptyLabel"
          @select="selectResult"
          @highlight="highlightResult"
        />
      </div>
    </OverlayScrollArea>
  </nav>
</template>

<script setup lang="ts">
  import SearchField from '@vue-src/components/common/form/SearchField.vue'
  import OverlayScrollArea from '@vue-src/components/common/scroll/OverlayScrollArea.vue'
  import { computed, ref, useTemplateRef, watchPostEffect } from 'vue'
  import NavigatorGroups from './NavigatorGroups.vue'
  import NavigatorResults from './NavigatorResults.vue'
  import { useNavigatorSearch } from './impl/useNavigatorSearch.js'
  import type { NavigatorGroup, NavigatorSearchResult, NavigatorTarget } from './types.js'

  const props = defineProps<{
    groups: readonly NavigatorGroup[]
    activePageId: string | null
    panelId: string
    title: string
    searchPlaceholder: string
    searchEmptyLabel: string
    /** 外部受控查询；省略时使用面板内部查询。 */
    searchQuery?: string
  }>()
  const emit = defineEmits<{
    select: [target: NavigatorTarget]
    'update:searchQuery': [value: string]
  }>()

  const root = useTemplateRef<HTMLElement>('root')
  const localQuery = ref('')
  const query = computed({
    get: () => props.searchQuery ?? localQuery.value,
    set: (value: string) => {
      if (props.searchQuery === undefined) localQuery.value = value
      else emit('update:searchQuery', value)
    },
  })
  const {
    activeResultIndex,
    hasQuery,
    results,
    selectResult,
    highlightResult,
    onKeydown,
  } = useNavigatorSearch(
    () => props.groups,
    (target) => emit('select', target),
    query,
  )

  /** 目录点击只产生页面目标，不带条目定位。 */
  function selectPage(page: string): void {
    emit('select', { page })
  }

  /** 返回 Navigator 后聚焦当前页面入口；没有选中项时停在导航容器。 */
  function focusActive(): void {
    const selected = root.value?.querySelector<HTMLElement>('[aria-current="page"]')
    if (selected) selected.focus()
    else root.value?.focus()
  }

  // 直接打开子页时把侧栏选中项滚入视野，滚动交给原生 viewport。
  watchPostEffect(() => {
    if (!props.activePageId) return
    root.value?.querySelector('[aria-current="page"]')?.scrollIntoView?.({ block: 'nearest' })
  })

  defineExpose({ focusActive })
</script>

<style scoped>
  .navigator-panel {
    display: flex;
    flex-direction: column;
    min-inline-size: 0;
    min-block-size: 0;
    border-inline-end: 1px solid var(--klc-color-ui-border);
    background: color-mix(in srgb, var(--klc-color-ui-input) 45%, var(--klc-color-ui-surface));
  }

  .navigator-panel__search {
    flex-shrink: 0;
    padding: var(--klc-space-12) var(--navigator-gutter, var(--klc-space-8)) var(--klc-space-8);
  }

  .navigator-panel__scroll {
    flex: 1;
    min-block-size: 0;
  }

  .navigator-panel__body {
    padding: 0 var(--navigator-gutter, var(--klc-space-8)) var(--klc-space-12);
  }
</style>
