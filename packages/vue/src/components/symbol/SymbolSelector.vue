<template>
  <div
    class="symbol-selector"
    :class="{
      'symbol-selector--field': variant === 'field',
      'symbol-selector--compact': compact,
    }"
  >
    <SelectionField
      v-if="variant === 'field'"
      :value="displayText"
      placeholder="选择品种"
      aria-haspopup="dialog"
      :aria-expanded="picker.showPopup"
      @click="picker.togglePopup"
    >
      <template v-if="loading && !retrying" #status>
        <LoadingSpinner class="symbol-selector__spinner" />
      </template>
      <template v-else-if="error || retrying" #status>
        <span class="symbol-selector__error" role="status">
          <IconTablerAlertTriangle class="symbol-selector__warn" aria-hidden="true" />
          <span class="symbol-selector__error-text">{{ errorTagText }}</span>
        </span>
      </template>
    </SelectionField>
    <BaseTooltip
      v-else
      :content="error || retrying ? `${displayText} · ${errorTagText}` : displayText"
      placement="bottom"
      :disabled="picker.showPopup"
    >
    <button
      type="button"
      class="control-button symbol-chip"
      :aria-expanded="picker.showPopup"
      aria-haspopup="dialog"
      @click="picker.togglePopup"
    >
      <span class="symbol-chip__code">{{ displayText }}</span>
      <LoadingSpinner v-if="loading && !retrying" class="symbol-selector__spinner" />
      <span
        v-else-if="error || retrying"
        class="symbol-selector__error"
        role="status"
      >
        <IconTablerAlertTriangle class="symbol-selector__warn" aria-hidden="true" />
        <span class="symbol-selector__error-text">{{ errorTagText }}</span>
      </span>
    </button>
    </BaseTooltip>
    <SymbolSearchDialog
      v-model:query="picker.searchQuery"
      v-model:active-source="picker.activeSourceTab"
      v-model:active-category="picker.activeCategory"
      :open="picker.showPopup"
      :results="picker.results"
      :sources="picker.sourceTabs"
      :loading="picker.loading"
      :error="picker.error"
      :selected-keys="selectedKeys"
      @select="selectSymbol"
      @close="picker.closePopup"
    >
      <template v-if="showManageSources" #actions>
        <AggregationSourceButton @click="openSourcesFromDialog" />
      </template>
      <template #item-trailing="{ item }">
        <span class="symbol-selector__trailing">
          <BaseChip v-if="formatSymbolMeta(item)" mono>{{ formatSymbolMeta(item) }}</BaseChip>
          <BaseTooltip
            v-if="showWatchlistAction && !watchlistKeys.has(symbolIdentityKey(item))"
            content="添加自选"
            placement="left"
          >
            <BaseButton
              variant="ghost"
              size="icon-xs"
              :aria-label="`添加自选 ${item.symbol}`"
              @click.stop="emit('addWatchlist', item)"
            >
              <IconTablerPlus aria-hidden="true" />
            </BaseButton>
          </BaseTooltip>
        </span>
      </template>
    </SymbolSearchDialog>
  </div>
</template>

<script setup lang="ts">
  import '@vue-src/components/common/menu/control-button.css'

  import BaseChip from '@vue-src/components/common/BaseChip.vue'
  import BaseButton from '@vue-src/components/common/button/BaseButton.vue'
  import LoadingSpinner from '@vue-src/components/common/feedback/LoadingSpinner.vue'
  import SelectionField from '@vue-src/components/common/form/SelectionField.vue'
  import BaseTooltip from '@vue-src/components/common/overlay/BaseTooltip.vue'
  import type { AggregationSourceDefinition } from '@vue-src/composables/market/useAggregationSources.js'
  import { formatSymbolMeta } from '@vue-src/composables/symbol/symbolSpec.js'
  import {
    type SearchableSymbol,
    type SymbolSearchFn,
    symbolIdentityKey,
  } from '@vue-src/composables/symbol/useSymbolSearch.js'
  import { useSymbolSourcePickerFromProps } from '@vue-src/composables/symbol/useSymbolSourcePicker.js'
  import {
    IconAlertTriangle as IconTablerAlertTriangle,
    IconPlus as IconTablerPlus,
  } from '@vue-src/icons/index.js'
  import { computed, watch } from 'vue'
  import AggregationSourceButton from './AggregationSourceButton.vue'
  import SymbolSearchDialog from './SymbolSearchDialog.vue'

  export type SymbolItem = SearchableSymbol

  const props = withDefaults(
    defineProps<{
      symbol: string
      selectedItem?: SymbolItem
      symbols: readonly SymbolItem[]
      search?: SymbolSearchFn<SymbolItem>
      loading?: boolean
      error?: boolean
      /** 加载中已有本轮失败信息时显示重试提示。 */
      retrying?: boolean
      /** 主品种拉取失败原因；与 error 同时为真时作为 chip title */
      errorMessage?: string
      /** chip 用于工具栏；field 用于表单里的通栏入口。 */
      variant?: 'chip' | 'field'
      /** 窄屏头部使用紧凑宽度，超长品种名省略显示。 */
      compact?: boolean
      /** 已注册数据源，用于筛选聚合源 */
      aggregationSources?: ReadonlyArray<AggregationSourceDefinition>
      /** 已启用的搜索源名称 */
      enabledSourceNames?: ReadonlySet<string>
      /** 已加入自选股的品种身份 */
      watchlistKeys?: ReadonlySet<string>
      /** 选择列表是否提供“添加自选”操作；警报等只选品种的场景关闭。 */
      showWatchlistAction?: boolean
      /** 是否在搜索栏提供数据源管理入口。 */
      showManageSources?: boolean
    }>(),
    {
      aggregationSources: () => [],
      enabledSourceNames: () => new Set<string>(),
      watchlistKeys: () => new Set<string>(),
      showWatchlistAction: true,
      showManageSources: true,
      variant: 'chip',
      compact: false,
    },
  )

  const emit = defineEmits<{
    (e: 'change', symbol: SymbolItem): void
    (e: 'addWatchlist', symbol: SymbolItem): void
    (e: 'manageSources'): void
  }>()

  const picker = useSymbolSourcePickerFromProps<SymbolItem>(props)

  const selectedKey = computed(() =>
    props.selectedItem ? symbolIdentityKey(props.selectedItem) : undefined,
  )
  const selectedKeys = computed(
    () => new Set(selectedKey.value === undefined ? [] : [selectedKey.value]),
  )

  const currentSymbol = computed<SymbolItem | undefined>(() => {
    if (!props.symbol) return undefined
    return selectedKey.value
      ? (props.symbols.find((s) => symbolIdentityKey(s) === selectedKey.value) ??
          (props.selectedItem?.symbol === props.symbol ? props.selectedItem : undefined))
      : props.symbols.find((s) => s.symbol === props.symbol)
  })

  const displayText = computed(() => {
    const cur = currentSymbol.value
    if (!cur) return props.symbol
    const name = cur.name || cur.symbol
    return cur.symbol === name ? cur.symbol : `${cur.symbol} - ${name}`
  })

  const errorTagText = computed(() => props.errorMessage?.trim() || '加载失败')

  /** 退出搜索后把焦点与操作交给行情设置。 */
  function openSourcesFromDialog(): void {
    picker.closePopup()
    emit('manageSources')
  }

  function selectSymbol(item: SymbolItem) {
    if (symbolIdentityKey(item) === selectedKey.value) {
      picker.closePopup()
      return
    }
    emit('change', item)
    picker.closePopup()
  }

  watch(
    () => props.symbol,
    () => {
      picker.closePopup()
    },
  )
</script>

<style scoped>
  .symbol-selector {
    position: relative;
    display: inline-flex;
    flex: 0 0 auto;
  }

  /* 表单里的通栏入口：占满字段列，触发器自己负责宽度。 */
  .symbol-selector--field {
    display: flex;
    width: 100%;
  }

  /* 窄屏移动头部：允许选择器收缩，超长品种名在胶囊内截断。 */
  .symbol-selector--compact {
    min-inline-size: 0;
  }

  .symbol-selector--compact .symbol-chip {
    max-inline-size: 38vw;
  }

  .symbol-chip__code {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    letter-spacing: 0.01em;
  }

  .symbol-selector__trailing {
    display: inline-flex;
    align-items: center;
    gap: var(--klc-space-4);
    flex: 0 0 auto;
  }

  @media (max-width: 768px), (max-height: 640px) {
    .symbol-chip {
      max-width: 120px;
    }
  }

  .symbol-selector__spinner {
    color: var(--klc-color-ui-muted);
  }

  .symbol-selector__error {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    max-width: 180px;
    min-width: 0;
    color: var(--klc-color-ui-danger-text);
    line-height: 1;
  }

  .symbol-selector__warn {
    display: block;
    width: 14px;
    height: 14px;
    color: inherit;
    flex-shrink: 0;
  }

  .symbol-selector__error-text {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    min-width: 0;
    font-size: 11px;
    line-height: 14px;
    color: inherit;
  }
</style>
