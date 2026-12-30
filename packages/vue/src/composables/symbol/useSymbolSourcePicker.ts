/** 商品搜索弹层的共享会话：统一导航只负责开关层，关键词、聚合源与品类是查询条件。 */
import {
  type SymbolCategoryId,
  symbolCategoryTypes,
} from '@vue-src/components/symbol/symbolCategories.js'
import { useAggregationSourceHealth } from '@vue-src/composables/market/useAggregationSourceHealth.js'
import {
  type AggregationSourceDefinition,
  isMockSourceName,
  supportsAggregationSourceSearch,
} from '@vue-src/composables/market/useAggregationSources.js'
import { useAggregationSourceTab } from '@vue-src/composables/market/useAggregationSourceTab.js'
import { useOrProvideNavigationService } from '@vue-src/features/navigation/index.js'
import { computed, reactive, ref, useId, watch } from 'vue'
import {
  type SearchableSymbol,
  type SymbolSearchFn,
  useSymbolSearch,
} from './useSymbolSearch.js'

/** 商品搜索弹层的数据源依赖；全部用 getter 读取，保证 props 变化可见。 */
interface SymbolSourcePickerOptions<T extends SearchableSymbol> {
  aggregationSources: () => ReadonlyArray<AggregationSourceDefinition>
  enabledSourceNames: () => ReadonlySet<string>
  search: () => SymbolSearchFn<T> | undefined
}

/**
 * 管理商品搜索弹层的开关、查询条件与远端搜索。
 *
 * @param options 数据源列表、启用集合与搜索函数
 * @returns 弹层开关、筛选条件与搜索结果
 */
function useSymbolSourcePicker<T extends SearchableSymbol>(
  options: SymbolSourcePickerOptions<T>,
) {
  const navigation = useOrProvideNavigationService()
  const owner = useId()
  const searchQuery = ref('')
  const activeSourceTab = useAggregationSourceTab()
  const activeCategory = ref<SymbolCategoryId>('all')
  const { onlineNameSet, refresh: refreshSourceHealth } = useAggregationSourceHealth()

  /** 当前组件对应的历史层；owner 隔离多个选择器实例。 */
  const layer = computed(() => {
    for (let index = navigation.layers.value.length - 1; index >= 0; index -= 1) {
      const current = navigation.layers.value[index]
      if (current?.kind === 'symbolSearch' && current.owner === owner) return current
    }
    return undefined
  })
  const showPopup = computed(() => layer.value !== undefined)

  /** 全局 + 已启用、在线且可搜索的数据源；失败源与 mock 在末尾。 */
  const sourceTabs = computed<Array<{ id: string; label: string }>>(() => {
    const enabled = options.enabledSourceNames()
    const online = onlineNameSet.value
    const searchable = options
      .aggregationSources()
      .filter(
        (source) =>
          enabled.has(source.name) &&
          online.has(source.name) &&
          supportsAggregationSourceSearch(source),
      )
      .slice()
      .sort((a, b) => Number(isMockSourceName(a.name)) - Number(isMockSourceName(b.name)))
    if (searchable.length === 0) return []
    return [
      { id: 'all', label: '全部' },
      ...searchable.map((source) => ({ id: source.name, label: source.displayName })),
    ]
  })

  /** 未选择聚合源时只搜索全部已启用、在线且可搜索的数据源。 */
  const defaultSources = computed(() =>
    sourceTabs.value.filter((tab) => tab.id !== 'all').map((tab) => tab.id),
  )
  const instrumentTypes = computed(() => symbolCategoryTypes(activeCategory.value))

  const search = useSymbolSearch<T>({
    query: searchQuery,
    search: computed(options.search),
    sourceFilter: activeSourceTab,
    instrumentTypes,
    defaultSources,
  })

  // 打开时刷新数据源健康状态；退出时清理查询避免下次残留。
  watch(showPopup, (show) => {
    if (!show) {
      searchQuery.value = ''
      return
    }
    void refreshSourceHealth(options.aggregationSources(), { names: options.enabledSourceNames() })
  })

  // 数据源列表变化时若当前聚合源已不存在，回到全部。
  watch(sourceTabs, (tabs) => {
    if (!tabs.some((tab) => tab.id === activeSourceTab.value)) activeSourceTab.value = 'all'
  })

  /** 打开弹层；从移动菜单进入时原位替换菜单层，避免返回时再次露出已消费的菜单。 */
  function openPopup(): void {
    if (showPopup.value) return
    if (navigation.layers.value.at(-1)?.kind === 'mobileMenu') {
      navigation.replace({ kind: 'symbolSearch', owner })
    } else {
      navigation.push({ kind: 'symbolSearch', owner })
    }
  }

  /** 关闭弹层并回到打开前页面。 */
  function closePopup(): void {
    if (!showPopup.value) return
    navigation.dismiss('symbolSearch')
    searchQuery.value = ''
  }

  function togglePopup(): void {
    if (showPopup.value) closePopup()
    else openPopup()
  }

  return reactive({
    showPopup,
    searchQuery,
    openPopup,
    closePopup,
    togglePopup,
    sourceTabs,
    activeSourceTab,
    activeCategory,
    ...search,
  })
}

/** 从组件 props 中派生选择器需要的字段。 */
export interface SymbolPickerProps<T extends SearchableSymbol> {
  search?: SymbolSearchFn<T>
  aggregationSources: ReadonlyArray<AggregationSourceDefinition>
  enabledSourceNames: ReadonlySet<string>
}

/**
 * 直接用 props 字段驱动选择器会话，每个弹层拥有独立的历史层所有者。
 *
 * @param props 搜索与数据源相关 props
 * @returns 弹层开关、筛选条件与搜索结果
 */
export function useSymbolSourcePickerFromProps<T extends SearchableSymbol>(
  props: SymbolPickerProps<T>,
) {
  return useSymbolSourcePicker(
    {
      aggregationSources: () => props.aggregationSources,
      enabledSourceNames: () => props.enabledSourceNames,
      search: () => props.search,
    },
  )
}
