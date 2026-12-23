// Agent 工具设置契约：工具菜单、调试草稿与命令集合。

import type {
  AgentErrorView,
  AgentToolDebugResult,
  AgentToolView,
} from '../../agent-contracts.js'

/** 工具调试与启用命令；与图表/宿主工具同源。 */
export interface AgentToolAdmin {
  listTools(): Promise<AgentToolView[]>
  setToolEnabled(name: string, enabled: boolean): Promise<void>
  debugTool(name: string, input: unknown): Promise<AgentToolDebugResult>
}

/** 工具设置页消费的领域状态与命令。 */
export interface AgentToolSettingsStore {
  tools: readonly AgentToolView[]
  toolInputs: Readonly<Record<string, string>>
  toolResults: Readonly<Record<string, AgentToolDebugResult>>
  toolErrors: Readonly<Record<string, string>>
  runningToolName: string | null
  /** 工具列表加载与启用命令错误。 */
  error: AgentErrorView | null

  /** 绑定当前 Workspace 的工具管理 API。 */
  bindAdmin(admin: AgentToolAdmin): void
  /** 读取工具列表并补齐调试参数草稿。 */
  loadTools(): Promise<void>
  /** 更新工具启用状态并刷新工具表。 */
  setToolEnabled(name: string, enabled: boolean): Promise<void>
  /** 保存工具调试参数草稿。 */
  setToolInput(name: string, input: string): void
  /** 执行一次工具调试，并把结果或错误写回对应工具。 */
  debugTool(name: string): Promise<void>
  /** 清理工具列表与启用命令错误。 */
  clearError(): void
}
