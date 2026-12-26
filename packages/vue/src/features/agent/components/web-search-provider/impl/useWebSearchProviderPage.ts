// 网络搜索提供商页导航：概览/详情切换、搜索过滤、当前来源选择与模式切换。

import type { AgentCopy } from '@vue-src/features/agent/agent-copy/index.js'
import type { AgentWebSearchProviderSettingsStore } from '@vue-src/features/agent/browser-agent/web-search-provider-settings/types.js'
import { isWebSearchProviderUsable } from '@vue-src/features/agent/browser-agent/web-search-provider-settings/types.js'
import { computed } from 'vue'
import { useCollectionPage } from '../../impl/useCollectionPage.js'
import type { WebSearchProviderMode } from '../types.js'

/** 管理网络搜索提供商页的概览/详情切换、搜索、模式与来源选择。 */
export function useWebSearchProviderPage(
  store: Pick<AgentWebSearchProviderSettingsStore, 'providers' | 'selection' | 'selectWebSearchProvider'>,
  copy: () => AgentCopy,
) {
  const {
    view,
    search: searchQuery,
    filtered: filteredProviders,
    selected: selectedProvider,
    openOverview,
    openDetail: openProvider,
  } = useCollectionPage({
    items: () => store.providers,
    searchText: (provider) => `${provider.name} ${provider.id}`,
  })

  /** 固定选择时的提供商 id；任意提供商模式为 null。 */
  const activeProviderId = computed(() =>
    store.selection?.kind === 'provider' ? store.selection.providerId : null,
  )

  /** 当前搜索方式；尚未载入宿主快照时按任意提供商展示，界面不会同时渲染该控件。 */
  const modeValue = computed<WebSearchProviderMode>(() =>
    store.selection?.kind === 'provider' ? 'provider' : 'any',
  )

  /** 搜索方式分段选项；标签与语言同源。 */
  const modeOptions = computed<readonly { value: WebSearchProviderMode; label: string }[]>(() => [
    { value: 'any', label: copy().webSearchAnyProvider },
    { value: 'provider', label: copy().webSearchSpecificProvider },
  ])

  /** 空状态文案：区分宿主无提供商与搜索无匹配。 */
  const emptyMessage = computed(() => {
    if (store.providers.length === 0) return copy().noWebSearchProviders
    if (filteredProviders.value.length === 0) return copy().noProvidersMatch
    return ''
  })

  /** 切换搜索方式；切到指定提供商时以列表中首个可用提供商作为显式初值，后续由卡片切换。 */
  async function selectMode(mode: WebSearchProviderMode): Promise<void> {
    if (mode === 'any') {
      await store.selectWebSearchProvider({ kind: 'any' })
      return
    }
    if (store.selection?.kind === 'provider') return
    const provider = store.providers.find(isWebSearchProviderUsable)
    if (!provider) return
    await store.selectWebSearchProvider({ kind: 'provider', providerId: provider.id })
  }

  /** 把指定提供商设为当前来源；不可用的提供商直接忽略，按钮本身也只对可用项展示。 */
  async function selectProvider(providerId: string): Promise<void> {
    const provider = store.providers.find((entry) => entry.id === providerId)
    if (!provider || !isWebSearchProviderUsable(provider)) return
    await store.selectWebSearchProvider({ kind: 'provider', providerId })
  }

  return {
    view,
    searchQuery,
    filteredProviders,
    selectedProvider,
    activeProviderId,
    modeValue,
    modeOptions,
    emptyMessage,
    openProvider,
    openOverview,
    selectMode,
    selectProvider,
  }
}
