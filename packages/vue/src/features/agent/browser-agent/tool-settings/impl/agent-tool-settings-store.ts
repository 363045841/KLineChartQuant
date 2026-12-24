// Agent 工具设置状态：只管理工具清单与启用开关，不承载 Provider、网络搜索或调试状态。
import type { Pinia } from 'pinia'
import { defineStore } from 'pinia'
import { ref, shallowRef } from 'vue'
import type { AgentErrorView, AgentToolView } from '../../../agent-contracts.js'
import { toAgentErrorView } from '../../../agent-error-view.js'
import type { AgentToolAdmin, AgentToolSettingsStore } from '../types.js'

/** 管理单个 Agent Workspace 的工具列表与启用命令。 */
function setupAgentToolSettingsStore() {
  const tools = shallowRef<readonly AgentToolView[]>([])
  const error = ref<AgentErrorView | null>(null)
  let admin: AgentToolAdmin | undefined

  /** 绑定当前 Workspace 的工具管理 API。 */
  function bindAdmin(toolsApi: AgentToolAdmin): void {
    admin = toolsApi
  }

  /** 清理列表加载与启用命令错误。 */
  function clearError(): void {
    error.value = null
  }

  /** 读取工具列表。 */
  async function loadTools(): Promise<void> {
    if (!admin) return
    error.value = null
    try {
      tools.value = await admin.listTools()
    } catch (caught) {
      error.value = toAgentErrorView(caught)
    }
  }

  /** 更新工具启用状态并刷新工具表。 */
  async function setToolEnabled(name: string, enabled: boolean): Promise<void> {
    if (!admin) return
    error.value = null
    try {
      await admin.setToolEnabled(name, enabled)
      await loadTools()
    } catch (caught) {
      error.value = toAgentErrorView(caught)
    }
  }

  return {
    tools,
    error,
    bindAdmin,
    loadTools,
    setToolEnabled,
    clearError,
  }
}

/** 管理单个 Agent Workspace 的工具设置；返回契约受公共接口约束。 */
export const useAgentToolSettingsStore: (pinia?: Pinia) => AgentToolSettingsStore = defineStore(
  'agent-tools-settings',
  setupAgentToolSettingsStore,
)
