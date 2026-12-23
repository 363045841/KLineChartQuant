// Agent 工具设置状态：只管理工具启用与调试，不承载 Provider 或网络搜索状态。
import type { Pinia } from 'pinia'
import { defineStore } from 'pinia'
import { ref, shallowRef } from 'vue'
import type {
  AgentErrorView,
  AgentToolDebugResult,
  AgentToolView,
} from '../../../agent-contracts.js'
import { toAgentErrorView } from '../../../agent-error-view.js'
import type { AgentToolAdmin, AgentToolSettingsStore } from '../types.js'

/** 管理单个 Agent Workspace 的工具列表与调试状态。 */
function setupAgentToolSettingsStore() {
  const tools = shallowRef<readonly AgentToolView[]>([])
  const toolInputs = shallowRef<Readonly<Record<string, string>>>({})
  const toolResults = shallowRef<Readonly<Record<string, AgentToolDebugResult>>>({})
  const toolErrors = shallowRef<Readonly<Record<string, string>>>({})
  const runningToolName = ref<string | null>(null)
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

  /** 读取工具列表并补齐调试参数草稿。 */
  async function loadTools(): Promise<void> {
    if (!admin) return
    error.value = null
    try {
      const next = await admin.listTools()
      tools.value = next
      const inputs = { ...toolInputs.value }
      for (const tool of next) inputs[tool.name] ??= '{\n  \n}'
      toolInputs.value = inputs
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

  /** 保存工具调试参数草稿。 */
  function setToolInput(name: string, input: string): void {
    toolInputs.value = { ...toolInputs.value, [name]: input }
  }

  /** 执行一次工具调试，并保留最近一次结果或错误。 */
  async function debugTool(name: string): Promise<void> {
    if (!admin || runningToolName.value) return
    let input: unknown
    try {
      input = JSON.parse(toolInputs.value[name] ?? '{}')
    } catch {
      toolErrors.value = { ...toolErrors.value, [name]: 'Parameters must be valid JSON.' }
      return
    }
    runningToolName.value = name
    toolErrors.value = { ...toolErrors.value, [name]: '' }
    try {
      const result = await admin.debugTool(name, input)
      toolResults.value = { ...toolResults.value, [name]: result }
    } catch (caught) {
      toolErrors.value = { ...toolErrors.value, [name]: toAgentErrorView(caught).message }
    } finally {
      runningToolName.value = null
    }
  }

  return {
    tools,
    toolInputs,
    toolResults,
    toolErrors,
    runningToolName,
    error,
    bindAdmin,
    loadTools,
    setToolEnabled,
    setToolInput,
    debugTool,
    clearError,
  }
}

/** 管理单个 Agent Workspace 的工具设置；返回契约受公共接口约束。 */
export const useAgentToolSettingsStore: (
  pinia?: Pinia,
) => AgentToolSettingsStore = defineStore('agent-tools-settings', setupAgentToolSettingsStore)
