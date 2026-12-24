// 网络搜索提供商设置状态：持有提供商列表与字段提交状态的唯一数据源。
import type { Pinia } from 'pinia'
import { defineStore } from 'pinia'
import { ref, shallowRef } from 'vue'
import type {
  AgentErrorView,
  WebSearchProviderAdmin,
  WebSearchProviderSnapshot,
  WebSearchProviderView,
} from '../../../agent-contracts.js'
import { toAgentErrorView } from '../../../agent-error-view.js'
import type {
  AgentWebSearchProviderSettingsStore,
  AgentWebSearchProviderSettingsView,
  WebSearchProviderCredentialState,
} from '../types.js'

/** 新建提供商条目的初始凭据字段状态。 */
function emptyCredential(): WebSearchProviderCredentialState {
  return { apiKeyValue: '', committing: false, error: null }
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
  const providers = shallowRef<readonly AgentWebSearchProviderSettingsView[]>([])
  const snapshotError = ref<AgentErrorView | null>(null)
  let admin: WebSearchProviderAdmin | undefined

  /** 绑定当前 Workspace 的网络搜索提供商管理 API。 */
  function bindAdmin(provider: WebSearchProviderAdmin): void {
    admin = provider
  }

  /** 更新指定提供商的字段状态，不改动宿主投影字段。 */
  function patchProvider(
    providerId: string,
    patch: Partial<WebSearchProviderCredentialState>,
  ): void {
    providers.value = providers.value.map((provider) =>
      provider.id === providerId ? { ...provider, ...patch } : provider,
    )
  }

  /** 用新快照替换宿主投影，保留其他提供商的字段状态并重置已提交提供商。 */
  function applySnapshot(snapshot: WebSearchProviderSnapshot, resetProviderId?: string): void {
    const current = providers.value
    providers.value = snapshot.providers.map((provider) => {
      if (provider.id === resetProviderId) return toSettingsView(provider)
      const existing = current.find((entry) => entry.id === provider.id)
      return existing ? toSettingsView(provider, existing) : toSettingsView(provider)
    })
  }

  /** 读取提供商列表与已保存状态。 */
  async function load(): Promise<void> {
    if (!admin) return
    snapshotError.value = null
    try {
      const snapshot = await admin.readWebSearchProvider()
      providers.value = snapshot.providers.map((provider) => toSettingsView(provider))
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

  return {
    providers,
    snapshotError,
    bindAdmin,
    load,
    commitApiKey,
  }
}

/** 管理单个 Agent Workspace 的网络搜索提供商设置；返回契约受公共接口约束。 */
export const useAgentWebSearchProviderSettingsStore: (
  pinia?: Pinia,
) => AgentWebSearchProviderSettingsStore = defineStore(
  'agent-web-search-provider-settings',
  setupAgentWebSearchProviderSettingsStore,
)
