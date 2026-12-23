// Provider 页导航：概览、创建与详情共享唯一视图状态，并按连接变化加载目录。
import { computed, ref, shallowRef, watch } from 'vue'
import type { AgentProviderSettingsStore } from '@vue-src/features/agent/browser-agent/provider-settings/types.js'
import type { ProviderViewState } from '../types.js'

/** 管理提供商页的概览/创建/详情切换、搜索与目录预取。 */
export function useProviderPage(store: AgentProviderSettingsStore) {
  const view = shallowRef<ProviderViewState>({ kind: 'overview' })
  const search = ref('')
  const visibleProviders = computed(() => {
    const query = search.value.trim().toLowerCase()
    if (!query) return store.providers
    return store.providers.filter((provider) =>
      [
        provider.name,
        provider.connection?.baseUrl ?? '',
        provider.connection?.protocol ?? '',
      ].some((value) => value.toLowerCase().includes(query)),
    )
  })
  const selectedProvider = computed(() => {
    const current = view.value
    if (current.kind !== 'detail') return null
    return store.providers.find((provider) => provider.id === current.providerId) ?? null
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
    () => (view.value.kind === 'detail' ? selectedProvider.value : null),
    (provider) => {
      if (view.value.kind === 'detail' && provider === null) view.value = { kind: 'overview' }
    },
    { flush: 'sync' },
  )
  watch(
    catalogSignature,
    () => {
      void store.loadCatalogs()
    },
    { immediate: true },
  )

  /** 返回提供商概览。 */
  function openOverview(): void {
    view.value = { kind: 'overview' }
  }

  /** 进入新建提供商流程。 */
  function openCreate(): void {
    view.value = { kind: 'create' }
  }

  /** 打开指定提供商详情；不存在时忽略。 */
  function openProvider(providerId: string): void {
    if (!store.providers.some((provider) => provider.id === providerId)) return
    view.value = { kind: 'detail', providerId }
  }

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
