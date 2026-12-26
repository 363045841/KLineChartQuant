// 网络搜索提供商设置契约：提供商列表、搜索方式选择、凭据字段状态与显式提交命令。

import type {
  AgentErrorView,
  WebSearchProviderAdmin,
  WebSearchProviderView,
  WebSearchSelection,
} from '../../agent-contracts.js'

export { isWebSearchProviderUsable } from '../../agent-contracts.js'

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
  /** 当前来源选择；宿主快照尚未载入时为 null。 */
  readonly selection: WebSearchSelection | null
  /** 读取提供商列表失败。 */
  readonly snapshotError: AgentErrorView | null
  /** 切换来源选择失败。 */
  readonly selectionError: AgentErrorView | null

  /** 绑定当前 Workspace 的网络搜索提供商管理 API。 */
  bindAdmin(admin: WebSearchProviderAdmin): void
  /** 读取提供商列表、已保存状态与当前选择。 */
  load(): Promise<void>
  /** 提交指定提供商的字段值；空值表示清除已保存凭据。 */
  commitApiKey(providerId: string, apiKey: string): Promise<void>
  /** 切换搜索来源选择。 */
  selectWebSearchProvider(selection: WebSearchSelection): Promise<void>
}
