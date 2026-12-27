<!-- 设置导航区：固定搜索与可滚动的分组目录，搜索结果复用同一列表模型。 -->
<template>
  <nav ref="root" class="settings-navigator" :aria-label="title">
    <div class="settings-navigator__search" @keydown="onKeydown">
      <SearchField
        ref="searchField"
        v-model="query"
        variant="compact"
        :placeholder="searchPlaceholder"
        :aria-label="searchPlaceholder"
      />
    </div>

    <OverlayScrollArea class="settings-navigator__scroll">
      <div class="settings-navigator__body">
        <SettingsNavigatorGroups
          v-if="!hasQuery"
          :groups="groups"
          :active-page-id="activePageId"
          :panel-id="panelId"
          @select="emit('select', { page: $event })"
        />
        <SettingsNavigatorResults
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
  import { useTemplateRef, watchPostEffect } from 'vue'
  import type { SettingsGroup, SettingsPageId, SettingsTarget } from '../types.js'
  import SettingsNavigatorGroups from './SettingsNavigatorGroups.vue'
  import SettingsNavigatorResults from './SettingsNavigatorResults.vue'
  import { useSettingsSearch } from './useSettingsSearch.js'

  const props = defineProps<{
    groups: readonly SettingsGroup<SettingsPageId>[]
    activePageId: SettingsPageId | null
    panelId: string
    title: string
    searchPlaceholder: string
    searchEmptyLabel: string
  }>()
  const emit = defineEmits<{ select: [target: SettingsTarget<SettingsPageId>] }>()

  const root = useTemplateRef<HTMLElement>('root')
  const searchField = useTemplateRef<InstanceType<typeof SearchField>>('searchField')
  const { query, activeResultIndex, hasQuery, results, selectResult, highlightResult, onKeydown } =
    useSettingsSearch(
      () => props.groups,
      (target) => emit('select', target),
    )

  /** 返回 Navigator 后把焦点还给当前页面链接；没有选中项时聚焦搜索框。 */
  function focusActive(): void {
    const selected = root.value?.querySelector<HTMLElement>('[aria-current="page"]')
    if (selected) selected.focus()
    else searchField.value?.focus()
  }

  // 直接打开子页时，将侧栏选中项滚入视野；滚动交给原生 viewport，浮层滑块自动提示。
  watchPostEffect(() => {
    if (!props.activePageId) return
    root.value?.querySelector('[aria-current="page"]')?.scrollIntoView?.({ block: 'nearest' })
  })

  defineExpose({ focusActive })
</script>

<style scoped>
  .settings-navigator {
    --settings-group-title-inset: var(--settings-navigator-inline-inset);

    display: flex;
    flex-direction: column;
    min-inline-size: 0;
    min-block-size: 0;
  }

  .settings-navigator__search {
    flex-shrink: 0;
    padding: var(--klc-space-12) var(--settings-navigator-gutter) var(--klc-space-8);
  }

  .settings-navigator__scroll {
    flex: 1;
    min-block-size: 0;
  }

  .settings-navigator__body {
    padding: 0 var(--settings-navigator-gutter) var(--klc-space-12);
  }
</style>
