// 网络搜索提供商页导航：概览、详情、搜索过滤与选中提供商派生。

import type { AgentCopy } from '@vue-src/features/agent/agent-copy/index.js'
import type { AgentWebSearchProviderSettingsStore } from '@vue-src/features/agent/browser-agent/web-search-provider-settings/types.js'
import { computed, ref, shallowRef, watch } from 'vue'
import type { WebSearchProviderViewState } from '../types.js'

/** 管理网络搜索提供商页的概览/详情切换、搜索与选中状态。 */
export function useWebSearchProviderPage(
  store: Pick<AgentWebSearchProviderSettingsStore, 'providers'>,
  copy: () => AgentCopy,
) {
  const view = shallowRef<WebSearchProviderViewState>({ kind: 'overview' })
  const searchQuery = ref('')

  /** 搜索只过滤提供商卡片；没有匹配项时整张卡片隐藏。 */
  const filteredProviders = computed(() => {
    const keyword = searchQuery.value.trim().toLowerCase()
    if (!keyword) return store.providers
    return store.providers.filter((provider) =>
      `${provider.name} ${provider.id}`.toLowerCase().includes(keyword),
    )
  })

  /** 当前详情提供商；由提供商列表和选中 id 实时派生，不保存对象副本。 */
  const selectedProvider = computed(() => {
    const current = view.value
    if (current.kind !== 'detail') return null
    return store.providers.find((provider) => provider.id === current.providerId) ?? null
  })

  /** 空状态文案：区分宿主无提供商与搜索无匹配。 */
  const emptyMessage = computed(() => {
    if (store.providers.length === 0) return copy().noWebSearchProviders
    if (filteredProviders.value.length === 0) return copy().noProvidersMatch
    return ''
  })

  // 选中的提供商被宿主移除时，立即收敛回概览。
  watch(
    () => view.value.kind === 'detail' && selectedProvider.value === null,
    (missing) => {
      if (missing) view.value = { kind: 'overview' }
    },
    { flush: 'sync' },
  )

  /** 进入指定提供商详情；提供商不存在时忽略。 */
  function openProvider(providerId: string): void {
    if (!store.providers.some((provider) => provider.id === providerId)) return
    view.value = { kind: 'detail', providerId }
  }

  /** 返回提供商概览，保留搜索词。 */
  function openOverview(): void {
    view.value = { kind: 'overview' }
  }

  return {
    view,
    searchQuery,
    filteredProviders,
    selectedProvider,
    emptyMessage,
    openProvider,
    openOverview,
  }
}
