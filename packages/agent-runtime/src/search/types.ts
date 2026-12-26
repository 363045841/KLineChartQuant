// 本文件定义网络搜索供应商、运行时工具与宿主设置共享的最小数据契约。

/** 单次搜索的默认结果数；工具与供应商共用同一个来源，避免两处各写一个 5。 */
export const DEFAULT_WEB_SEARCH_LIMIT = 5

/** 单次网络搜索请求。 */
export interface WebSearchRequest {
  readonly query: string
  readonly limit?: number
}

/** 可供 Agent 引用的搜索结果来源。 */
export interface WebSearchSource {
  readonly title: string
  readonly url: string
  readonly snippet: string
  readonly publishedAt?: string
}

/** 网络搜索凭据；只保存已配置的提供商 API Key。 */
export interface WebSearchCredential {
  readonly id: string
  readonly apiKey: string
}

/** 搜索来源选择：固定某个提供商，或在全部可用提供商之间自动切换。 */
export type WebSearchSelection =
  | { readonly kind: 'any' }
  | { readonly kind: 'provider'; readonly providerId: string }

/** 宿主投影给搜索运行时的当前配置。 */
export interface WebSearchRuntimeSettings {
  readonly selection: WebSearchSelection
  readonly credentials: readonly WebSearchCredential[]
}

/** 单次搜索执行的调用上下文。 */
export interface WebSearchContext {
  readonly signal: AbortSignal
  readonly sessionId: string
}

/** 可替换的网络搜索供应商。 */
export interface WebSearchProvider {
  /** 执行搜索并返回标准化来源。 */
  search(
    request: WebSearchRequest,
    context: WebSearchContext,
  ): Promise<readonly WebSearchSource[]>
}

/** 创建搜索供应商运行实例所需的依赖。 */
export interface WebSearchProviderOptions {
  /** 用户保存的 API Key；省略表示走免密钥通道。 */
  readonly apiKey?: string
  /** 宿主注入的 fetch 实现。 */
  readonly fetch: typeof globalThis.fetch
}

/** 搜索提供商注册描述符：元数据、凭据要求与运行时工厂的唯一事实来源。 */
export interface WebSearchProviderDescriptor {
  readonly id: string
  readonly name: string
  /** 用户申请 API Key 的提供商官方页面。 */
  readonly apiKeyUrl: string
  /** 是否必须保存 API Key 才能执行搜索。 */
  readonly apiKeyRequired: boolean
  /** 按当前凭据创建单次搜索执行器。 */
  readonly create: (options: WebSearchProviderOptions) => WebSearchProvider
}
