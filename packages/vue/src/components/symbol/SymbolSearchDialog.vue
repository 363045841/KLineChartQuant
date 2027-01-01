<!-- 专用品种搜索弹窗：单列搜索、品类 chips、聚合源选择与结果列表，不依赖 Navigator 页面体系。 -->
<template>
  <BaseModal
    v-bind="$attrs"
    class="symbol-search-dialog"
    :open="open"
    :aria-label="title"
    size="2xl"
    body="list"
    initial-focus="container"
    :presentation="layout === 'compact' ? 'fullscreen' : 'dialog'"
    :data-dialog-layout="layout"
    @update:open="!$event && emit('close')"
  >
    <div v-if="open" class="symbol-search-dialog__root">
      <div class="symbol-search-dialog__search-row">
        <SearchField
          v-model="queryModel"
          class="symbol-search-dialog__search-field"
          variant="flush"
          :placeholder="searchPlaceholder"
          :aria-label="searchPlaceholder"
        >
          <template v-if="$slots.actions" #actions>
            <slot name="actions" />
          </template>
        </SearchField>
        <BaseButton
          class="symbol-search-dialog__close"
          variant="ghost"
          size="icon-xs"
          :aria-label="closeLabel"
          @click="emit('close')"
        >
          <IconX aria-hidden="true" />
        </BaseButton>
      </div>

      <div class="symbol-search-dialog__filters">
        <div class="symbol-search-dialog__chips" aria-label="品种品类">
          <button
            v-for="option in SYMBOL_CATEGORY_OPTIONS"
            :key="option.id"
            type="button"
            class="symbol-search-dialog__chip"
            :class="{ 'is-active': activeCategoryModel === option.id }"
            :aria-pressed="activeCategoryModel === option.id"
            @click="activeCategoryModel = option.id"
          >
            {{ option.label }}
          </button>
        </div>
        <DropMenu
          class="symbol-search-dialog__source"
          label="聚合源"
          trigger-variant="select"
          :tooltip="false"
          :trigger-value="`聚合源：${activeSourceLabel}`"
          :groups="sourceGroups"
          @select="selectSource"
        />
      </div>

      <div class="symbol-search-dialog__content">
        <slot name="before-results" />
        <SymbolSearchEmpty
          v-if="loading || results.length === 0"
          :loading="loading"
          :error="error"
        />
        <div v-else class="symbol-search-dialog__list" role="listbox" aria-label="商品列表">
          <div
            v-for="item in results"
            :key="symbolIdentityKey(item)"
            class="symbol-search-dialog__item"
            :class="{ 'is-selected': selectedKeys?.has(symbolIdentityKey(item)) }"
            role="option"
            :aria-selected="selectedKeys?.has(symbolIdentityKey(item)) ?? false"
          >
            <button type="button" class="symbol-search-dialog__select" @click="emit('select', item)">
              <span class="symbol-search-dialog__lead">
                <SymbolAvatar :symbol="item" size="md" />
                <span class="symbol-search-dialog__text">
                  <span class="symbol-search-dialog__code">{{ item.symbol }}</span>
                  <span class="symbol-search-dialog__desc">{{ item.name }}</span>
                </span>
              </span>
            </button>
            <slot name="item-trailing" :item="item" />
          </div>
        </div>
      </div>
    </div>
  </BaseModal>
</template>

<script setup lang="ts">
  import BaseButton from '@vue-src/components/common/button/BaseButton.vue'
  import BaseModal from '@vue-src/components/common/dialog/BaseModal.vue'
  import SearchField from '@vue-src/components/common/form/SearchField.vue'
  import DropMenu from '@vue-src/components/common/menu/DropMenu.vue'
  import type { DropMenuGroup } from '@vue-src/components/common/menu/dropMenuTypes.js'
  import {
    SYMBOL_CATEGORY_OPTIONS,
    type SymbolCategoryId,
  } from '@vue-src/components/symbol/symbolCategories.js'
  import type { SearchableSymbol } from '@vue-src/composables/symbol/useSymbolSearch.js'
  import { symbolIdentityKey } from '@vue-src/composables/symbol/useSymbolSearch.js'
  import { useOrProvideLayoutMode } from '@vue-src/features/layout/index.js'
  import { IconX } from '@vue-src/icons/index.js'
  import { computed } from 'vue'
  import SymbolAvatar from './logo/SymbolAvatar.vue'
  import SymbolSearchEmpty from './SymbolSearchEmpty.vue'

  defineOptions({ inheritAttrs: false })

  const props = withDefaults(
    defineProps<{
      open: boolean
      title?: string
      results: ReadonlyArray<SearchableSymbol>
      sources: ReadonlyArray<{ readonly id: string; readonly label: string }>
      loading?: boolean
      error?: boolean
      selectedKeys?: ReadonlySet<string>
      searchPlaceholder?: string
      closeLabel?: string
    }>(),
    {
      title: '搜索商品',
      loading: false,
      error: false,
      selectedKeys: undefined,
      searchPlaceholder: '搜索代码或名称…',
      closeLabel: '关闭',
    },
  )
  const emit = defineEmits<{
    close: []
    select: [item: SearchableSymbol]
  }>()

  const queryModel = defineModel<string>('query', { required: true })
  const activeSourceModel = defineModel<string>('activeSource', { required: true })
  const activeCategoryModel = defineModel<SymbolCategoryId>('activeCategory', { required: true })
  const { mode: layout } = useOrProvideLayoutMode()

  /** 聚合源下拉直接投影现有 sources 契约，选中态由当前值派生。 */
  const sourceGroups = computed<DropMenuGroup[]>(() => [
    {
      id: 'aggregation-sources',
      label: '聚合源',
      items: props.sources.map((source) => ({
        id: source.id,
        label: source.label,
        checked: source.id === activeSourceModel.value,
        selection: 'radio',
      })),
    },
  ])
  const activeSourceLabel = computed(
    () => props.sources.find((source) => source.id === activeSourceModel.value)?.label ?? '',
  )

  function selectSource(_groupId: string, itemId: string): void {
    activeSourceModel.value = itemId
  }
</script>

<style scoped>
  .symbol-search-dialog__root {
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    flex: 1;
    min-inline-size: 0;
    min-block-size: 0;
  }

  .symbol-search-dialog__search-row {
    display: flex;
    align-items: center;
    gap: var(--klc-space-4);
    padding: var(--klc-space-8) var(--klc-space-12);
    border-block-end: 1px solid var(--klc-color-ui-border);
    flex-shrink: 0;
  }

  .symbol-search-dialog__search-field {
    flex: 1 1 auto;
    min-inline-size: 0;
  }

  .symbol-search-dialog__close {
    flex: 0 0 auto;
  }

  .symbol-search-dialog__filters {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--klc-space-12);
    padding: var(--klc-space-8) var(--klc-space-12);
    border-block-end: 1px solid var(--klc-color-ui-border);
    flex-shrink: 0;
  }

  .symbol-search-dialog__chips {
    display: flex;
    align-items: center;
    gap: var(--klc-space-4);
    min-inline-size: 0;
    overflow-x: auto;
    scrollbar-width: none;
  }

  .symbol-search-dialog__chip {
    flex: 0 0 auto;
    padding: var(--klc-space-4) var(--klc-space-12);
    border: 1px solid var(--klc-color-ui-border);
    border-radius: 999px;
    background: transparent;
    color: var(--klc-color-ui-muted);
    font: inherit;
    font-size: var(--klc-text-12-font-size);
    line-height: var(--klc-text-12-line-height);
    cursor: pointer;
  }

  .symbol-search-dialog__chip:hover {
    background: var(--klc-color-ui-hover);
    color: var(--klc-color-ui-text);
  }

  .symbol-search-dialog__chip.is-active {
    background: var(--klc-color-ui-text);
    border-color: var(--klc-color-ui-text);
    color: var(--klc-color-ui-surface);
  }

  .symbol-search-dialog__source {
    flex: 0 0 auto;
  }

  .symbol-search-dialog__content {
    flex: 1;
    min-block-size: 0;
    overflow-y: auto;
    padding: 0;
  }

  .symbol-search-dialog__list {
    display: flex;
    flex-direction: column;
  }

  .symbol-search-dialog__item {
    display: flex;
    align-items: center;
    gap: var(--klc-space-8);
    padding-inline: var(--klc-space-12);
    border-block-end: 1px solid var(--klc-color-ui-border);
  }

  .symbol-search-dialog__item:hover {
    background: var(--klc-color-ui-hover);
  }

  .symbol-search-dialog__item:last-child {
    border-block-end: 0;
  }

  .symbol-search-dialog__item.is-selected {
    background: var(--klc-color-ui-selected);
  }

  .symbol-search-dialog__select {
    min-inline-size: 0;
    flex: 1 1 auto;
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding-block: var(--klc-space-8);
    border: 0;
    background: transparent;
    color: var(--klc-color-ui-text);
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  .symbol-search-dialog__lead {
    min-inline-size: 0;
    display: inline-flex;
    align-items: center;
    gap: var(--klc-space-12);
  }

  .symbol-search-dialog__text {
    min-inline-size: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .symbol-search-dialog__code {
    font-size: 13px;
    line-height: 1.2;
    color: var(--klc-color-ui-text);
    overflow-wrap: anywhere;
  }

  .symbol-search-dialog__desc {
    font-size: 11px;
    line-height: 1.2;
    color: var(--klc-color-ui-muted);
    overflow-wrap: anywhere;
  }
</style>
