/**
 * Agent 设置契约：宿主文档模型与唯一写入端口。
 *
 * 实现（校验与投影）在 `impl/agent-settings`，本文件不依赖它。
 * 文档只保存源事实与用户偏好；有效模型、标题模型与可用性由契约派生函数计算。
 */
import type {
  ProviderApiProtocol,
  ProviderModelSelection,
  ProviderModelView,
  TitleModelSelection,
} from '../contracts/provider.js'
import type { WebSearchCredential, WebSearchSelection } from '../search/types.js'

/** 一个已保存的 Provider 连接。 */
export interface AgentProviderConnection {
  baseUrl: string
  headers: Record<string, string>
  protocol: ProviderApiProtocol
}

/** 一个已保存的 Provider；停用只隐藏，不删除配置。 */
export interface AgentProvider {
  id: string
  name: string
  apiKey: string
  connectionRevision: number
  connection?: AgentProviderConnection
  /** 用户显式停用的 Provider；停用后其模型不进入任何可选池。 */
  disabled: boolean
  /** 已发现的全部模型；目录同步时由宿主校验并固化。 */
  models: ProviderModelView[]
  /** 用户显式停用的模型 id 偏好；不要求对应模型当前仍存在。 */
  disabledModelIds: string[]
}

/** 宿主设置文档；唯一事实来源。 */
export interface AgentSettingsDocument {
  version: number
  /** 每次写入递增；跨线程快照用它丢弃过期应答。 */
  revision: number
  providers: AgentProvider[]
  /** 用户上次选择的模型偏好；不可用时由派生层忽略。 */
  modelPreference?: ProviderModelSelection
  /** 会话标题总结模型偏好；固定目标不可用时有效值回退为跟随运行模型。 */
  titleModelPreference: TitleModelSelection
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
