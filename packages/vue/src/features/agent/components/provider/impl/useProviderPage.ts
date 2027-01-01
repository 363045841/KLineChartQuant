// Provider 页导航：源导航状态只由用户命令写入，有效视图由当前 Provider/模型快照派生。
import type { ProviderModelView, ProviderView } from '@vue-src/features/agent/agent-contracts.js'
import { isProviderEnabled } from '@vue-src/features/agent/agent-contracts.js'
import type { AgentProviderSettingsStore } from '@vue-src/features/agent/browser-agent/provider-settings/types.js'
import { computed, ref, watch } from 'vue'
import { useCollectionPage } from '../../impl/useCollectionPage.js'

/** Provider 设置页的有效视图：能力页和详情页共享同一个 Provider 来源。 */
type ProviderPageView =
  | { kind: 'overview' }
  | { kind: 'create' }
  | { kind: 'detail'; provider: ProviderView }
  | { kind: 'capabilities'; provider: ProviderView; model: ProviderModelView }

/** 管理提供商页的概览/创建/详情/模型能力切换、停用列表、搜索与目录预取。 */
export function useProviderPage(store: AgentProviderSettingsStore) {
  const activeProviders = computed(() => store.providers.filter(isProviderEnabled))
  const disabledProviders = computed(() =>
    store.providers.filter((provider) => !isProviderEnabled(provider)),
  )
  const {
    view: collectionView,
    search,
    filtered: visibleProviders,
    selected: selectedProvider,
    openOverview: openCollectionOverview,
    openCreate: openCollectionCreate,
    openDetail: openCollectionDetail,
  } = useCollectionPage({
    items: () => activeProviders.value,
    searchText: (provider) =>
      [provider.name, provider.connection?.baseUrl ?? '', provider.connection?.protocol ?? ''].join(
        '\n',
      ),
  })
  // 能力页目标只记录用户导航意图；目标模型被目录移除或 Provider 删除时由派生视图自然回退。
  const capabilityTarget = ref<{ providerId: string; modelId: string } | null>(null)
  const capabilityProvider = computed(() => {
    const target = capabilityTarget.value
    if (!target) return null
    return (
      store.providers.find(
        (provider) => provider.id === target.providerId && isProviderEnabled(provider),
      ) ?? null
    )
  })
  const capabilityModel = computed(() => {
    const target = capabilityTarget.value
    if (!target) return null
    return capabilityProvider.value?.models.find((model) => model.id === target.modelId) ?? null
  })
  const pageView = computed<ProviderPageView>(() => {
    const provider = capabilityProvider.value
    const model = capabilityModel.value
    if (provider && model) return { kind: 'capabilities', provider, model }
    if (collectionView.value.kind === 'create') return { kind: 'create' }
    const detailProvider = selectedProvider.value
    if (collectionView.value.kind === 'detail' && detailProvider) {
      return { kind: 'detail', provider: detailProvider }
    }
    return { kind: 'overview' }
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

  /** 清除能力页导航目标；仅由用户显式导航命令调用。 */
  function clearCapabilityTarget(): void {
    capabilityTarget.value = null
  }

  /** 返回概览页。 */
  function openOverview(): void {
    clearCapabilityTarget()
    openCollectionOverview()
  }

  /** 进入新建流程。 */
  function openCreate(): void {
    clearCapabilityTarget()
    openCollectionCreate()
  }

  /** 进入指定 Provider 详情。 */
  function openProvider(providerId: string): void {
    clearCapabilityTarget()
    openCollectionDetail(providerId)
  }

  /** 打开指定模型的能力设置页。 */
  function openModelCapabilities(providerId: string, modelId: string): void {
    capabilityTarget.value = { providerId, modelId }
  }

  /** 返回模型所在的提供商详情页。 */
  function closeModelCapabilities(): void {
    clearCapabilityTarget()
  }

  /** 从概览停用列表启用提供商。 */
  function enableProvider(providerId: string): void {
    store.clearError('provider')
    void store.setProviderEnabled(providerId, true)
  }

  return {
    view: pageView,
    search,
    visibleProviders,
    disabledProviders,
    openOverview,
    openCreate,
    openProvider,
    openModelCapabilities,
    closeModelCapabilities,
    enableProvider,
  }
}
