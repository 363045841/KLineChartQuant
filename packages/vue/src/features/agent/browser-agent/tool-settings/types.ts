// Agent 工具设置契约：工具清单与启用命令集合。

import type { AgentErrorView, AgentToolView } from '../../agent-contracts.js'

/** 工具启用命令；与图表/宿主工具同源。 */
export interface AgentToolAdmin {
  listTools(): Promise<AgentToolView[]>
  setToolEnabled(name: string, enabled: boolean): Promise<void>
}

/** 工具设置页消费的领域状态与命令。 */
export interface AgentToolSettingsStore {
  tools: readonly AgentToolView[]
  /** 工具列表加载与启用命令错误。 */
  error: AgentErrorView | null

  /** 绑定当前 Workspace 的工具管理 API。 */
  bindAdmin(admin: AgentToolAdmin): void
  /** 读取工具列表。 */
  loadTools(): Promise<void>
  /** 更新工具启用状态并刷新工具表。 */
  setToolEnabled(name: string, enabled: boolean): Promise<void>
  /** 清理工具列表与启用命令错误。 */
  clearError(): void
}
