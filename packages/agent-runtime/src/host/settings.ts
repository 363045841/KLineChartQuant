/**
 * Agent 设置契约：宿主文档模型与唯一写入端口。
 *
 * 实现（存储、校验、迁移）在 `impl/agent-settings`，本文件不依赖它。
 */
import type {
  ProviderApiProtocol,
  ProviderModelSelection,
  ProviderReasoningEffort,
} from '../contracts/provider.js'

/** 一个已保存的 Provider 连接。 */
export interface AgentProviderConnection {
  baseUrl: string
  headers: Record<string, string>
  protocol: ProviderApiProtocol
}

/** 启用模型池中的一条记录；元数据在加入时由宿主校验并固化。 */
export interface AgentProviderModel {
  id: string
  name: string
  contextWindow?: number
  maxOutputTokens: number
  reasoningEfforts: ProviderReasoningEffort[]
  defaultReasoningEffort?: ProviderReasoningEffort
}

/** 一个已保存的 Provider；所有 Provider 同时可用，不存在激活标记。 */
export interface AgentProvider {
  id: string
  name: string
  apiKey: string
  connectionRevision: number
  connection?: AgentProviderConnection
  enabledModels: AgentProviderModel[]
}

/** 一个已保存凭据的网络搜索提供商。 */
export interface AgentWebSearchProvider {
  id: string
  apiKey: string
}

/** 宿主设置文档；唯一事实来源。 */
export interface AgentSettingsDocument {
  version: number
  /** 每次写入递增；跨线程快照用它丢弃过期应答。 */
  revision: number
  providers: AgentProvider[]
  /** 全局选中的模型；由 providerId + modelId 唯一标识。 */
  selectedModel?: ProviderModelSelection
  disabledTools: string[]
  /** 网络搜索提供商凭据；仅存宿主文档，密钥永不出宿主。 */
  webSearchProviders: AgentWebSearchProvider[]
}

/** 设置文档的持久化端口；`read` 在从未写入时返回 null。 */
export interface AgentSettingsStorage {
  read(): Promise<unknown>
  write(document: unknown): Promise<void>
}

/** 宿主只依赖这一个写入端口；校验、迁移与规范化留在实现。 */
export interface AgentSettings {
  read(): Promise<AgentSettingsDocument>
  update(change: (draft: AgentSettingsDocument) => void): Promise<AgentSettingsDocument>
  importLegacy(raw: unknown): Promise<void>
}
