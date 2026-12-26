// 网络搜索提供商设置状态：持有提供商列表、当前选择与字段提交状态的唯一数据源。
import type { Pinia } from 'pinia'
import { defineStore } from 'pinia'
import { computed, ref, shallowRef } from 'vue'
import type {
  AgentErrorView,
  WebSearchProviderAdmin,
  WebSearchProviderSnapshot,
  WebSearchProviderView,
  WebSearchSelection,
} from '../../../agent-contracts.js'
import { toAgentErrorView } from '../../../agent-error-view.js'
import type {
  AgentWebSearchProviderSettingsStore,
  AgentWebSearchProviderSettingsView,
  WebSearchProviderCredentialState,
} from '../types.js'

/** 宿主快照在页面上的完整投影；提供商列表与选择始终作为同一个对象原子替换。 */
interface WebSearchProviderState {
  readonly providers: readonly AgentWebSearchProviderSettingsView[]
  readonly selection: WebSearchSelection
}

/** 新建提供商条目的初始凭据字段状态。 */
function emptyCredential(): WebSearchProviderCredentialState {
  return { apiKeyValue: '', committing: false, error: null }
}

/** 只取出页面本地维护的凭据字段状态，避免旧宿主投影字段覆盖新快照。 */
function credentialStateOf(
  view: AgentWebSearchProviderSettingsView,
): WebSearchProviderCredentialState {
  return {
    apiKeyValue: view.apiKeyValue,
    committing: view.committing,
    error: view.error,
  }
}

/** 把宿主提供商视图与本地字段状态合成页面消费的完整条目。 */
function toSettingsView(
  provider: WebSearchProviderView,
  credential: WebSearchProviderCredentialState = emptyCredential(),
): AgentWebSearchProviderSettingsView {
  return { ...provider, ...credential }
}

/** 管理单个 Agent Workspace 的网络搜索提供商设置。 */
function setupAgentWebSearchProviderSettingsStore() {
  const state = shallowRef<WebSearchProviderState | null>(null)
  const snapshotError = ref<AgentErrorView | null>(null)
  const selectionError = ref<AgentErrorView | null>(null)
  const providers = computed<readonly AgentWebSearchProviderSettingsView[]>(
    () => state.value?.providers ?? [],
  )
  const selection = computed<WebSearchSelection | null>(() => state.value?.selection ?? null)
  let admin: WebSearchProviderAdmin | undefined

  /** 绑定当前 Workspace 的网络搜索提供商管理 API。 */
  function bindAdmin(provider: WebSearchProviderAdmin): void {
    admin = provider
  }

  /** 更新指定提供商的字段状态，保持同一份快照里的选择不变。 */
  function patchProvider(
    providerId: string,
    patch: Partial<WebSearchProviderCredentialState>,
  ): void {
    const current = state.value
    if (!current) return
    state.value = {
      ...current,
      providers: current.providers.map((provider) =>
        provider.id === providerId ? { ...provider, ...patch } : provider,
      ),
    }
  }

  /** 用新快照替换宿主投影，保留其他提供商的字段状态并重置已提交提供商。 */
  function applySnapshot(
    snapshot: WebSearchProviderSnapshot,
    resetProviderId?: string,
  ): void {
    const current = state.value
    state.value = {
      selection: snapshot.selection,
      providers: snapshot.providers.map((provider) => {
        if (provider.id === resetProviderId) return toSettingsView(provider)
        const existing = current?.providers.find((entry) => entry.id === provider.id)
        return existing
          ? toSettingsView(provider, credentialStateOf(existing))
          : toSettingsView(provider)
      }),
    }
  }

  /** 读取提供商列表、已保存状态与当前选择。 */
  async function load(): Promise<void> {
    if (!admin) return
    snapshotError.value = null
    selectionError.value = null
    try {
      const snapshot = await admin.readWebSearchProvider()
      state.value = {
        selection: snapshot.selection,
        providers: snapshot.providers.map((provider) => toSettingsView(provider)),
      }
    } catch (caught) {
      snapshotError.value = toAgentErrorView(caught)
    }
  }

  /** 提交字段值；空值表示清除凭据，成功后清空输入并以宿主快照为唯一状态。 */
  async function commitApiKey(providerId: string, apiKey: string): Promise<void> {
    const current = providers.value.find((provider) => provider.id === providerId)
    if (!admin || !current || current.committing) return
    patchProvider(providerId, { apiKeyValue: apiKey, committing: true, error: null })
    try {
      const snapshot = await admin.saveWebSearchProviderApiKey(providerId, apiKey)
      applySnapshot(snapshot, providerId)
    } catch (caught) {
      patchProvider(providerId, { committing: false, error: toAgentErrorView(caught) })
    }
  }

  /** 切换来源选择，成功后以宿主返回的完整快照同时更新列表与选择。 */
  async function selectWebSearchProvider(selectionValue: WebSearchSelection): Promise<void> {
    if (!admin) return
    selectionError.value = null
    try {
      const snapshot = await admin.selectWebSearchProvider(selectionValue)
      applySnapshot(snapshot)
    } catch (caught) {
      selectionError.value = toAgentErrorView(caught)
    }
  }

  return {
    providers,
    selection,
    snapshotError,
    selectionError,
    bindAdmin,
    load,
    commitApiKey,
    selectWebSearchProvider,
  }
}

/** 管理单个 Agent Workspace 的网络搜索提供商设置；返回契约受公共接口约束。 */
export const useAgentWebSearchProviderSettingsStore: (
  pinia?: Pinia,
) => AgentWebSearchProviderSettingsStore = defineStore(
  'agent-web-search-provider-settings',
  setupAgentWebSearchProviderSettingsStore,
)
