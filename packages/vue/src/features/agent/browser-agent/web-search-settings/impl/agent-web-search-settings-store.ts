// 网络搜索凭据设置状态：只管理 Exa API Key 草稿与已保存状态。
import type { Pinia } from 'pinia'
import { defineStore } from 'pinia'
import { computed, ref, shallowRef } from 'vue'
import type {
  AgentErrorView,
  WebSearchAdmin,
  WebSearchSnapshot,
} from '../../../agent-contracts.js'
import { toAgentErrorView } from '../../../agent-error-view.js'
import type { AgentWebSearchSettingsStore } from '../types.js'

/** 管理单个 Agent Workspace 的网络搜索凭据设置。 */
function setupAgentWebSearchSettingsStore() {
  const snapshot = shallowRef<WebSearchSnapshot | null>(null)
  const apiKeyDraft = ref('')
  const saving = ref(false)
  const snapshotError = ref<AgentErrorView | null>(null)
  const saveError = ref<AgentErrorView | null>(null)
  const configured = computed(() => snapshot.value?.configured ?? false)
  let admin: WebSearchAdmin | undefined

  /** 绑定当前 Workspace 的网络搜索管理 API。 */
  function bindAdmin(webSearch: WebSearchAdmin): void {
    admin = webSearch
  }

  /** 读取已保存凭据状态。 */
  async function load(): Promise<void> {
    if (!admin) return
    snapshotError.value = null
    try {
      snapshot.value = await admin.readWebSearch()
    } catch (caught) {
      snapshotError.value = toAgentErrorView(caught)
    }
  }

  /** 保存草稿；空值表示清除已保存凭据。 */
  async function save(): Promise<boolean> {
    if (!admin) return false
    saving.value = true
    saveError.value = null
    try {
      snapshot.value = await admin.saveExaKey(apiKeyDraft.value.trim())
      apiKeyDraft.value = ''
      return true
    } catch (caught) {
      saveError.value = toAgentErrorView(caught)
      return false
    } finally {
      saving.value = false
    }
  }

  /** 丢弃未提交草稿与保存错误。 */
  function clearDraft(): void {
    apiKeyDraft.value = ''
    saveError.value = null
  }

  return {
    snapshot,
    apiKeyDraft,
    saving,
    snapshotError,
    saveError,
    configured,
    bindAdmin,
    load,
    save,
    clearDraft,
  }
}

/** 管理单个 Agent Workspace 的网络搜索凭据设置；返回契约受公共接口约束。 */
export const useAgentWebSearchSettingsStore: (
  pinia?: Pinia,
) => AgentWebSearchSettingsStore = defineStore(
  'agent-web-search-settings',
  setupAgentWebSearchSettingsStore,
)
