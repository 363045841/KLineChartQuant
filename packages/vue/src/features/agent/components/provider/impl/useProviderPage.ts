// Provider 页导航：概览、创建、详情与模型能力页共享唯一视图状态，并按连接与启停变化加载目录。

import { isProviderEnabled } from '@vue-src/features/agent/agent-contracts.js'
import type { AgentProviderSettingsStore } from '@vue-src/features/agent/browser-agent/provider-settings/types.js'
import { computed, ref, watch } from 'vue'
import { useCollectionPage } from '../../impl/useCollectionPage.js'

/** 管理提供商页的概览/创建/详情切换、停用列表、模型能力页、搜索与目录预取。 */
export function useProviderPage(store: AgentProviderSettingsStore) {
  const activeProviders = computed(() => store.providers.filter(isProviderEnabled))
  const disabledProviders = computed(() =>
    store.providers.filter((provider) => !isProviderEnabled(provider)),
  )
  const {
    view,
    search,
    filtered: visibleProviders,
    selected: selectedProvider,
    openOverview,
    openCreate,
    openDetail: openProvider,
  } = useCollectionPage({
    items: () => activeProviders.value,
    searchText: (provider) =>
      [provider.name, provider.connection?.baseUrl ?? '', provider.connection?.protocol ?? ''].join(
        '\n',
      ),
  })
  const capabilityTarget = ref<{ providerId: string; modelId: string } | null>(null)
  const capabilityProvider = computed(() => {
    const target = capabilityTarget.value
    if (!target) return null
    return store.providers.find((provider) => provider.id === target.providerId) ?? null
  })
  const capabilityModel = computed(() => {
    const target = capabilityTarget.value
    if (!target) return null
    return capabilityProvider.value?.models.find((model) => model.id === target.modelId) ?? null
  })
  const catalogSignature = computed(() =>
    store.providers
      .map(
        (provider) =>
          `${provider.id}:${provider.disabled ? 'off' : 'on'}:${provider.connection ? provider.connectionRevision : 'none'}`,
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
  // 模型能力页的目标被目录刷新移除或 Provider 删除时清空目标，避免残留状态在之后重新生效。
  watch([capabilityProvider, capabilityModel], ([provider, model]) => {
    if (capabilityTarget.value && (!provider || !model)) capabilityTarget.value = null
  })

  /** 打开指定模型的能力设置页。 */
  function openModelCapabilities(providerId: string, modelId: string): void {
    capabilityTarget.value = { providerId, modelId }
  }

  /** 返回模型所在的提供商详情页。 */
  function closeModelCapabilities(): void {
    capabilityTarget.value = null
  }

  /** 从概览停用列表启用提供商。 */
  function enableProvider(providerId: string): void {
    store.clearError('provider')
    void store.setProviderEnabled(providerId, true)
  }

  return {
    view,
    search,
    visibleProviders,
    disabledProviders,
    selectedProvider,
    capabilityProvider,
    capabilityModel,
    openOverview,
    openCreate,
    openProvider,
    openModelCapabilities,
    closeModelCapabilities,
    enableProvider,
  }
}
