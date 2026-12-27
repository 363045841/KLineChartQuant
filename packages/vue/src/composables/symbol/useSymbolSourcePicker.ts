/** 商品选择弹层的共享状态：开关统一落到统一导航 History，聚合源 Tab 与搜索仍是局部查询状态。 */

import { useAggregationSourceHealth } from '@vue-src/composables/market/useAggregationSourceHealth.js'
import {
  type AggregationSourceDefinition,
  isMockSourceName,
  supportsAggregationSourceSearch,
} from '@vue-src/composables/market/useAggregationSources.js'
import { useAggregationSourceTab } from '@vue-src/composables/market/useAggregationSourceTab.js'
import type { SymbolSearchMode } from '@vue-src/components/symbol/types.js'
import { useOrProvideNavigationService } from '@vue-src/features/navigation/index.js'
import { computed, reactive, ref, useId, watch } from 'vue'
import {
  type SearchableSymbol,
  type SymbolSearchFn,
  symbolIdentityKey,
  useSymbolSearch,
} from './useSymbolSearch.js'
import type { NavigatorGroup, NavigatorTarget } from '@vue-src/components/common/navigation/types.js'
import { IconSearch as IconSearchPage } from '@vue-src/icons/index.js'

/** 商品选择弹层的数据源依赖；全部用 getter 读取，保证 props 变化可见。 */
interface SymbolSourcePickerOptions<T extends SearchableSymbol> {
  aggregationSources: () => ReadonlyArray<AggregationSourceDefinition>
  enabledSourceNames: () => ReadonlySet<string>
  symbols: () => ReadonlyArray<T>
  search: () => SymbolSearchFn<T> | undefined
}

/**
 * 管理商品选择弹层的搜索、数据源 Tab 与 History 层开关。
 *
 * @param options 数据源列表、启用集合与搜索函数
 * @param mode 弹层模式，区分主品种选择与比较商品选择
 * @returns 弹层开关、数据源 Tab 与搜索结果
 */
function useSymbolSourcePicker<T extends SearchableSymbol>(
  options: SymbolSourcePickerOptions<T>,
  mode: SymbolSearchMode,
) {
  const navigation = useOrProvideNavigationService()
  const owner = useId()
  const searchQuery = ref('')
  const activeSourceTab = useAggregationSourceTab()
  const { onlineNameSet, refresh: refreshSourceHealth } = useAggregationSourceHealth()

  /** 当前组件对应的历史层；owner 与 mode 共同隔离多个选择器实例。 */
  const layer = computed(() => {
    for (let index = navigation.layers.value.length - 1; index >= 0; index -= 1) {
      const current = navigation.layers.value[index]
      if (current?.kind === 'symbolSearch' && current.owner === owner && current.mode === mode) {
        return current
      }
    }
    return undefined
  })
  const showPopup = computed(() => layer.value !== undefined)
  const navigatorTarget = computed<NavigatorTarget | null>(() => layer.value?.target ?? null)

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

  /** 未选择数据源时只搜索全部已启用、在线且可搜索的数据源。 */
  const defaultSources = computed(() =>
    sourceTabs.value.filter((tab) => tab.id !== 'all').map((tab) => tab.id),
  )

  const search = useSymbolSearch<T>({
    query: searchQuery,
    symbols: computed(options.symbols),
    search: computed(options.search),
    sourceFilter: activeSourceTab,
    defaultSources,
  })

  /** 聚合源投影为 Navigator 页面；无多源时保留「全部」默认页。 */
  const navigatorGroups = computed<readonly NavigatorGroup[]>(() => {
    const pages = sourceTabs.value.length > 0
      ? sourceTabs.value
      : [{ id: 'all', label: '全部' }]
    return [
      {
        id: 'symbol-sources',
        label: '聚合源',
        pages: pages.map((tab) => ({
          id: tab.id,
          label: tab.label,
          icon: IconSearchPage,
          keywords: [tab.label],
          items: search.results.value
            .filter((item) => tab.id === 'all' || item.source === tab.id)
            .map((item) => ({
              id: symbolIdentityKey(item),
              label: item.symbol,
              keywords: [item.name, item.exchange],
            })),
        })),
      },
    ]
  })

  // 导航目标页同步当前聚合源，使右侧详情与 Navigator 页面保持一致。
  watch(
    () => navigatorTarget.value?.page,
    (page) => {
      activeSourceTab.value =
        page && sourceTabs.value.some((tab) => tab.id === page) ? page : 'all'
    },
    { immediate: true },
  )

  // 打开时刷新数据源健康状态；退出时清理查询避免下次残留。
  watch(showPopup, (show) => {
    if (!show) {
      searchQuery.value = ''
      return
    }
    void refreshSourceHealth(options.aggregationSources(), { names: options.enabledSourceNames() })
  })

  // 数据源列表变化时若当前 Tab 已不存在，回到全部。
  watch(sourceTabs, (tabs) => {
    if (!tabs.some((tab) => tab.id === activeSourceTab.value)) activeSourceTab.value = 'all'
  })

  /** 打开弹层；从移动菜单进入时原位替换菜单层，避免返回时再次露出已消费的菜单。 */
  function openPopup(): void {
    if (showPopup.value) return
    if (navigation.layers.value.at(-1)?.kind === 'mobileMenu') {
      navigation.replace({ kind: 'symbolSearch', owner, mode })
    } else {
      navigation.push({ kind: 'symbolSearch', owner, mode })
    }
  }

  /** 关闭弹层并回到打开前页面。 */
  function closePopup(): void {
    if (!showPopup.value) return
    navigation.dismiss('symbolSearch')
    searchQuery.value = ''
  }

  /** 压入来源页面目标；同一页面不重复压栈。 */
  function selectPage(page: string): void {
    if (!showPopup.value) return
    activeSourceTab.value = page
    if (navigatorTarget.value?.page === page) return
    navigation.push({ kind: 'symbolSearch', owner, mode, target: { page } })
  }

  /** 从详情页返回 Navigator 根页。 */
  function back(): void {
    if (navigatorTarget.value) navigation.pop()
  }

  /** 通过 Navigator 条目身份找回当前搜索结果中的商品。 */
  function findResult(key: string): T | undefined {
    return search.results.value.find((item) => symbolIdentityKey(item) === key)
  }

  /** 统一处理 Navigator 条目选中：命中商品就回调选择，否则进入来源页面。 */
  function handleNavigatorSelect(target: NavigatorTarget, pick: (item: T) => void): void {
    if (target.item) {
      const item = findResult(target.item)
      if (item) pick(item)
      return
    }
    selectPage(target.page)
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
    selectPage,
    back,
    findResult,
    handleNavigatorSelect,
    navigatorGroups,
    navigatorTarget,
    sourceTabs,
    activeSourceTab,
    ...search,
  })
}

/** 从组件 props 中派生选择器需要的字段。 */
export interface SymbolPickerProps<T extends SearchableSymbol> {
  symbols: ReadonlyArray<T>
  search?: SymbolSearchFn<T>
  aggregationSources: ReadonlyArray<AggregationSourceDefinition>
  enabledSourceNames: ReadonlySet<string>
}

/**
 * 直接用 props 字段驱动选择器会话，每个弹层拥有独立的历史层所有者。
 *
 * @param props 品种、搜索与数据源相关 props
 * @param mode 弹层模式
 * @returns 弹层开关、数据源 Tab 与搜索结果
 */
export function useSymbolSourcePickerFromProps<T extends SearchableSymbol>(
  props: SymbolPickerProps<T>,
  mode: SymbolSearchMode,
) {
  return useSymbolSourcePicker(
    {
      aggregationSources: () => props.aggregationSources,
      enabledSourceNames: () => props.enabledSourceNames,
      symbols: () => props.symbols,
      search: () => props.search,
    },
    mode,
  )
}
