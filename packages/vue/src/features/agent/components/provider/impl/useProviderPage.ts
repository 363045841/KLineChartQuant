// Provider 页导航：概览、创建与详情共享唯一视图状态，并按连接变化加载目录。
import { computed, watch } from 'vue'
import type { AgentProviderSettingsStore } from '@vue-src/features/agent/browser-agent/provider-settings/types.js'
import { useCollectionPage } from '../../impl/useCollectionPage.js'

/** 管理提供商页的概览/创建/详情切换、搜索与目录预取。 */
export function useProviderPage(store: AgentProviderSettingsStore) {
  const {
    view,
    search,
    filtered: visibleProviders,
    selected: selectedProvider,
    openOverview,
    openCreate,
    openDetail: openProvider,
  } = useCollectionPage({
    items: () => store.providers,
    searchText: (provider) =>
      [provider.name, provider.connection?.baseUrl ?? '', provider.connection?.protocol ?? ''].join(
        '\n',
      ),
  })
  const catalogSignature = computed(() =>
    store.providers
      .map(
        (provider) =>
          `${provider.id}:${provider.connection ? provider.connectionRevision : 'none'}`,
      )
      .join('|'),
  )

  watch(
    catalogSignature,
    () => {
      void store.loadModels()
    },
    { immediate: true },
  )

  return {
    view,
    search,
    visibleProviders,
    selectedProvider,
    openOverview,
    openCreate,
    openProvider,
  }
}
