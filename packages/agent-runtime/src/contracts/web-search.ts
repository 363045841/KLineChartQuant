// 网络搜索提供商域契约：管理提供商状态与凭据视图；密钥本身永不出宿主。

/** 单个网络搜索提供商的只读视图。 */
export interface WebSearchProviderView {
  readonly id: string
  readonly name: string
  /** 用户申请 API Key 的提供商官方页面。 */
  readonly apiKeyUrl: string
  readonly apiKeyConfigured: boolean
}

/** 网络搜索提供商状态的只读投影。 */
export interface WebSearchProviderSnapshot {
  readonly providers: readonly WebSearchProviderView[]
}

/** 网络搜索提供商管理 API；空 API Key 表示清除该提供商已保存凭据。 */
export interface WebSearchProviderAdmin {
  /** 读取当前网络搜索提供商列表与配置状态。 */
  readWebSearchProvider(): Promise<WebSearchProviderSnapshot>
  /** 保存或清除指定网络搜索提供商的 API Key。 */
  saveWebSearchProviderApiKey(
    providerId: string,
    apiKey: string,
  ): Promise<WebSearchProviderSnapshot>
}
