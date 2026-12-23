// 网络搜索服务凭据设置契约：已保存状态、未提交草稿与保存命令。

import type { AgentErrorView, WebSearchAdmin, WebSearchSnapshot } from '../../agent-contracts.js'

/** 网络搜索凭据设置页的领域状态与命令。 */
export interface AgentWebSearchSettingsStore {
  /** 最近一次读取或保存后的已保存状态。 */
  snapshot: WebSearchSnapshot | null
  /** 未提交的 API Key 草稿。 */
  apiKeyDraft: string
  saving: boolean
  /** 读取已保存状态失败。 */
  snapshotError: AgentErrorView | null
  /** 保存或清除凭据失败。 */
  saveError: AgentErrorView | null
  /** 派生：已保存凭据存在。 */
  configured: boolean

  /** 绑定当前 Workspace 的网络搜索管理 API。 */
  bindAdmin(admin: WebSearchAdmin): void
  /** 读取已保存凭据状态。 */
  load(): Promise<void>
  /** 保存草稿；空值表示清除已保存凭据。 */
  save(): Promise<boolean>
  /** 丢弃未提交草稿与错误。 */
  clearDraft(): void
}
