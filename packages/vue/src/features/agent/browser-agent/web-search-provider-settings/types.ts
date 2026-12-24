// 网络搜索提供商设置契约：提供商列表、凭据字段状态与显式提交命令。

import type {
  AgentErrorView,
  WebSearchProviderAdmin,
  WebSearchProviderView,
} from '../../agent-contracts.js'

/** 单个提供商的凭据字段状态。 */
export interface WebSearchProviderCredentialState {
  /** 输入框当前值；成功后清空，失败时保留用于修正。 */
  readonly apiKeyValue: string
  readonly committing: boolean
  /** 提交 API Key 失败。 */
  readonly error: AgentErrorView | null
}

/** 设置页消费的完整提供商视图：宿主投影 + 字段编辑状态。 */
export interface AgentWebSearchProviderSettingsView
  extends WebSearchProviderView,
    WebSearchProviderCredentialState {}

/** 网络搜索提供商设置页消费的领域状态与命令。 */
export interface AgentWebSearchProviderSettingsStore {
  readonly providers: readonly AgentWebSearchProviderSettingsView[]
  /** 读取提供商列表失败。 */
  readonly snapshotError: AgentErrorView | null

  /** 绑定当前 Workspace 的网络搜索提供商管理 API。 */
  bindAdmin(admin: WebSearchProviderAdmin): void
  /** 读取提供商列表与已保存状态。 */
  load(): Promise<void>
  /** 提交指定提供商的字段值；空值表示清除已保存凭据。 */
  commitApiKey(providerId: string, apiKey: string): Promise<void>
}
