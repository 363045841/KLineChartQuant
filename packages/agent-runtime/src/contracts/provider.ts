/**
 * Provider 域契约：宿主文档的只读投影、远端可用模型目录与页面可发起的命令集合。
 *
 * 页面不持有 Provider 状态：读只有一个入口 `snapshot()`，写全部是命令并返回同一口径的
 * 完整快照；跨线程载荷只含标识与普通数据，不传视图对象。
 */

/** 受支持的 OpenAI-compatible API 协议。 */
export const PROVIDER_API_PROTOCOLS = ['openai-responses', 'openai-completions'] as const

export type ProviderApiProtocol = (typeof PROVIDER_API_PROTOCOLS)[number]

/** 模型可声明的思考强度。 */
export const PROVIDER_REASONING_EFFORTS = ['high', 'medium', 'low', 'none'] as const

export type ProviderReasoningEffort = (typeof PROVIDER_REASONING_EFFORTS)[number]

/** Provider 未声明单次输出上限时使用的具名默认值。 */
export const DEFAULT_PROVIDER_MAX_OUTPUT_TOKENS = 16_384

/** 一个可加入模型池或被选中的模型记录。 */
export interface ProviderModelView {
  id: string
  name: string
  contextWindow?: number
  maxOutputTokens?: number
  reasoningEfforts?: readonly ProviderReasoningEffort[]
  defaultReasoningEffort?: ProviderReasoningEffort
}

/** 已保存的连接设置；不含凭据。 */
export interface ProviderConnectionView {
  baseUrl: string
  headers: Record<string, string>
  protocol: ProviderApiProtocol
}

/** 一份完整提供商的只读视图；所有提供商同时可用，不存在激活项。 */
export interface ProviderView {
  id: string
  name: string
  connection: ProviderConnectionView | null
  /** 连接版本；保存连接变化时递增，用于判定已取回的目录是否仍对应当前连接。 */
  connectionRevision: number
  credentialPresent: boolean
  /** 该提供商加入全局模型池的启用模型。 */
  enabledModels: readonly ProviderModelView[]
}

/** 全局选中的模型；跨提供商唯一标识由 providerId + modelId 组成。 */
export interface ProviderModelSelection {
  providerId: string
  modelId: string
  reasoningEffort?: ProviderReasoningEffort
}

/** 全部提供商与全局模型选择的完整只读快照；页面渲染 Provider 的唯一事实来源。 */
export interface ProviderSnapshot {
  /** 宿主文档的写入版本；页面据此丢弃过期应答。 */
  revision: number
  providers: readonly ProviderView[]
  selectedModel: ProviderModelSelection | null
}

/** 一次远端可用模型目录读取结果；不持久化，每次按需现取。 */
export interface ProviderCatalogView {
  providerId: string
  /** 读取时该提供商的连接版本。 */
  connectionRevision: number
  availableModels: readonly ProviderModelView[]
}

/** 新建提供商时提交的连接输入；API Key 为空表示不保存凭据。 */
export interface ProviderConnectionDraftInput {
  baseUrl: string
  headers: Record<string, string>
  protocol: ProviderApiProtocol
  apiKey?: string
}

/** 保存连接的命令输入；名称与连接一次提交，`apiKey` 留空表示保留已保存的凭据。 */
export interface ProviderConnectionInput extends ProviderConnectionDraftInput {
  providerId: string
  name: string
}

/**
 * Provider 管理 API：宿主实现、页面调用，任何行为都不得绕过。
 *
 * 命令只接收标识与普通数据，返回新快照；唯一触网的是 `refreshCatalog`。
 */
export interface ProviderAdmin {
  /** 读取当前完整快照。 */
  snapshot(): Promise<ProviderSnapshot>
  /** 原子新建提供商并保存其连接。 */
  createProvider(name: string, connection: ProviderConnectionDraftInput): Promise<ProviderSnapshot>
  /** 删除提供商及其凭据与模型池；若选中其模型同步清空选择。 */
  deleteProvider(providerId: string): Promise<ProviderSnapshot>
  /** 同时保存提供商名称与连接；连接变化时递增连接版本，模型池保持不动。 */
  saveConnection(input: ProviderConnectionInput): Promise<ProviderSnapshot>
  /** 读取远端可用模型目录；宿主不缓存，每次都现取。 */
  refreshCatalog(providerId: string): Promise<ProviderCatalogView>
  /** 把一个模型加入该提供商的启用模型集合。 */
  addModel(providerId: string, model: ProviderModelView): Promise<ProviderSnapshot>
  /** 从启用模型集合移除一个模型；若是全局选中项则一并清空选择。 */
  removeModel(providerId: string, modelId: string): Promise<ProviderSnapshot>
  /** 选择全局运行使用的模型。 */
  selectModel(providerId: string, modelId: string): Promise<ProviderSnapshot>
  /** 设置全局选中模型的思考强度；模型未声明该档位时明确报错。 */
  setReasoningEffort(effort: ProviderReasoningEffort | undefined): Promise<ProviderSnapshot>
}
