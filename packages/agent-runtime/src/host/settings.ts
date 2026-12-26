/**
 * Agent 设置契约：宿主文档模型与唯一写入端口。
 *
 * 实现（校验与投影）在 `impl/agent-settings`，本文件不依赖它。
 */
import type {
  ProviderApiProtocol,
  ProviderModelSelection,
  ProviderReasoningEffort,
} from '../contracts/provider.js'
import type { WebSearchCredential, WebSearchSelection } from '../search/types.js'

/** 一个已保存的 Provider 连接。 */
export interface AgentProviderConnection {
  baseUrl: string
  headers: Record<string, string>
  protocol: ProviderApiProtocol
}

/** 一个 Provider 模型记录；元数据在目录同步时由宿主校验并固化。 */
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
  /** 已发现的全部模型。 */
  models: AgentProviderModel[]
  /** 用户显式停用的模型 id；可用模型为 models 与它的差集。 */
  disabledModelIds: string[]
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
  /** 网络搜索来源选择：任意可用提供商或指定某个提供商。 */
  webSearchSelection: WebSearchSelection
  /** 网络搜索提供商凭据；仅存宿主文档，密钥永不出宿主。 */
  webSearchProviders: WebSearchCredential[]
}

/** 设置文档的持久化端口；`read` 在从未写入时返回 null。 */
export interface AgentSettingsStorage {
  read(): Promise<unknown>
  write(document: unknown): Promise<void>
}

/** 宿主只依赖这一个写入端口；校验与投影留在实现。 */
export interface AgentSettings {
  read(): Promise<AgentSettingsDocument>
  update(change: (draft: AgentSettingsDocument) => void): Promise<AgentSettingsDocument>
}
