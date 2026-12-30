<template>
  <div class="compare-chip-wrap" :class="{ 'compare-chip-wrap--dialog-only': dialogOnly }">
    <template v-if="!dialogOnly">
    <BaseTooltip content="比较商品" placement="bottom" :disabled="picker.showPopup">
    <button
      type="button"
      class="control-button compare-chip"
      :class="{ 'is-open': picker.showPopup }"
      :aria-expanded="picker.showPopup"
      aria-haspopup="dialog"
      @click="picker.togglePopup"
    >
      <span class="compare-chip__icon" aria-hidden="true">
        <IconTablerPlus />
      </span>
      <span class="compare-chip__text">比较商品</span>
      <span v-if="comparisonLoading" class="compare-chip__spinner klc-spin" />
      <BaseChip v-if="selected.length > 0" tone="accent">{{ selected.length }}</BaseChip>
    </button>
    </BaseTooltip>
    </template>
    <SymbolSearchDialog
      v-model:query="picker.searchQuery"
      v-model:active-source="picker.activeSourceTab"
      v-model:active-category="picker.activeCategory"
      :open="picker.showPopup"
      :results="comparisonSymbols"
      :sources="picker.sourceTabs"
      :loading="picker.loading"
      :error="picker.error"
      :selected-keys="selectedSet"
      @select="toggleSymbol"
      @close="picker.closePopup"
    >
      <template #actions>
        <AggregationSourceButton @click="openSourcesFromDialog" />
      </template>
      <template #before-results>
        <div v-if="selected.length > 0" class="compare-selected">
          <div class="compare-selected__header">
            <span class="compare-selected__title">已添加商品</span>
          </div>
          <div class="compare-selected__list">
            <div
              v-for="item in displayItems"
              :key="symbolIdentityKey(item)"
              class="compare-selected__item"
            >
              <span
                class="compare-selected__color"
                :style="{ background: comparisonColors?.get(symbolIdentityKey(item)) ?? 'var(--klc-color-ui-muted)' }"
              />
              <span class="compare-selected__code">{{ item.symbol }}</span>
              <span class="compare-selected__desc">{{ item.name }}</span>
              <button
                type="button"
                class="compare-selected__remove"
                :aria-label="'移除 ' + item.symbol"
                @click="removeSymbol(item)"
              >
                <IconX class="compare-selected__remove-icon" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </template>
      <template #item-trailing="{ item }">
        <span class="compare-row__trailing">
          <BaseChip v-if="formatSymbolMeta(item)" mono>{{ formatSymbolMeta(item) }}</BaseChip>
          <span v-if="isSelected(item)" class="compare-row__check" aria-hidden="true">
            <IconCheck class="compare-row__check-icon" aria-hidden="true" />
          </span>
        </span>
      </template>
    </SymbolSearchDialog>
  </div>
</template>

<script setup lang="ts">
  import '@vue-src/components/common/menu/control-button.css'

  import BaseChip from '@vue-src/components/common/BaseChip.vue'
  import LoadingSpinner from '@vue-src/components/common/feedback/LoadingSpinner.vue'
  import BaseTooltip from '@vue-src/components/common/overlay/BaseTooltip.vue'
  import type { AggregationSourceDefinition } from '@vue-src/composables/market/useAggregationSources.js'
  import { formatSymbolMeta } from '@vue-src/composables/symbol/symbolSpec.js'
  import {
    type SymbolSearchFn,
    symbolIdentityKey,
    uniqueSymbolsByIdentity,
  } from '@vue-src/composables/symbol/useSymbolSearch.js'
  import { useSymbolSourcePickerFromProps } from '@vue-src/composables/symbol/useSymbolSourcePicker.js'
  import { IconCheck, IconPlus as IconTablerPlus, IconX } from '@vue-src/icons/index.js'
  import { computed } from 'vue'
  import AggregationSourceButton from './AggregationSourceButton.vue'
  import SymbolSearchDialog from './SymbolSearchDialog.vue'
  import type { SymbolItem } from './SymbolSelector.vue'

  const props = withDefaults(
    defineProps<{
      symbols: SymbolItem[]
      search?: SymbolSearchFn<SymbolItem>
      selected?: string[]
      selectedItems?: SymbolItem[]
      comparisonColors?: ReadonlyMap<string, string>
      comparisonLoading?: boolean
      aggregationSources?: ReadonlyArray<AggregationSourceDefinition>
      enabledSourceNames?: ReadonlySet<string>
      /** 仅渲染比较搜索弹层，供移动端菜单复用同一份状态与弹层。 */
      dialogOnly?: boolean
    }>(),
    {
      selected: () => [],
      selectedItems: () => [],
      aggregationSources: () => [],
      enabledSourceNames: () => new Set<string>(),
      dialogOnly: false,
    },
  )
  const emit = defineEmits<{
    (e: 'add', item: SymbolItem): void
    (e: 'remove', code: string): void
    (e: 'manageSources'): void
  }>()
  const picker = useSymbolSourcePickerFromProps<SymbolItem>(props)

  const selectedSet = computed(() => new Set(props.selected))

  const displayItems = computed<SymbolItem[]>(() => {
    if (props.selectedItems.length > 0) return props.selectedItems
    const set = selectedSet.value
    return props.symbols.filter((symbol) => set.has(symbolIdentityKey(symbol)))
  })

  const comparisonSymbols = computed(() => uniqueSymbolsByIdentity(picker.results))

  function isSelected(item: SymbolItem): boolean {
    return selectedSet.value.has(symbolIdentityKey(item))
  }

  function toggleSymbol(item: SymbolItem) {
    if (isSelected(item)) {
      emit('remove', symbolIdentityKey(item))
    } else {
      emit('add', item)
    }
  }

  function removeSymbol(item: SymbolItem) {
    emit('remove', symbolIdentityKey(item))
  }

  /** 退出搜索后把焦点与操作交给行情设置。 */
  function openSourcesFromDialog(): void {
    picker.closePopup()
    emit('manageSources')
  }

  defineExpose({
    open: () => picker.openPopup(),
  })
</script>

<style scoped>
  .compare-chip-wrap {
    position: relative;
    display: inline-flex;
    flex: 0 0 auto;
  }

  .compare-chip-wrap--dialog-only {
    display: contents;
  }

  .compare-chip__icon {
    display: inline-flex;
    align-items: center;
    color: var(--klc-color-ui-muted);
    /* Tabler 图标在 24 viewBox 内四周留白，15px 下左右各约 3px；抵消后使视觉间距与 DropMenu 触发器一致 */
    margin-inline: -3px;
  }

  .compare-chip__icon svg {
    width: 15px;
    height: 15px;
  }

  .compare-chip__spinner {
    display: inline-block;
    width: 12px;
    height: 12px;
    border: 2px solid var(--klc-color-ui-muted);
    border-top-color: transparent;
    border-radius: 50%;
  }

  .compare-selected {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: var(--klc-space-8) var(--klc-space-12);
    border-bottom: 1px solid var(--klc-color-ui-border);
  }

  .compare-selected__header {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .compare-selected__title {
    font-size: 12px;
    color: var(--klc-color-ui-muted);
  }

  .compare-selected__list {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .compare-selected__item {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 4px 8px;
    border: 0;
    border-radius: 6px;
    background: var(--klc-color-ui-hover);
    font-size: 12px;
    line-height: 1.3;
  }

  .compare-selected__color {
    display: inline-block;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    flex-shrink: 0;
  }

  .compare-selected__code {
    color: var(--klc-color-ui-text);
  }

  .compare-selected__desc {
    color: var(--klc-color-ui-muted);
    font-size: 11px;
    max-width: 100px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .compare-selected__remove {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 16px;
    height: 16px;
    padding: 0;
    border: none;
    border-radius: 50%;
    background: transparent;
    color: var(--klc-color-ui-muted);
    cursor: pointer;
    transition:
      background 0.12s ease,
      color 0.12s ease;
    flex-shrink: 0;
  }

  .compare-selected__remove:hover {
    background: var(--klc-color-ui-highlight);
    color: var(--klc-color-ui-accent);
  }

  .compare-selected__remove-icon {
    width: 12px;
    height: 12px;
  }

  .compare-row__trailing {
    display: inline-flex;
    align-items: center;
    gap: var(--klc-space-4);
    flex: 0 0 auto;
  }

  .compare-row__check {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    color: var(--klc-color-ui-accent);
    flex-shrink: 0;
  }

  .compare-row__check-icon {
    width: 16px;
    height: 16px;
  }
</style>
