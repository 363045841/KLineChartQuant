// 网络搜索服务凭据域契约：独立于 Provider 配置与工具开关。

/** 网络搜索服务凭据的只读状态；密钥永不出宿主。 */
export interface WebSearchSnapshot {
  configured: boolean
}

/** 网络搜索服务凭据管理 API；空 Key 保存表示清除已保存凭据。 */
export interface WebSearchAdmin {
  /** 读取当前凭据配置状态。 */
  readWebSearch(): Promise<WebSearchSnapshot>
  /** 保存或清除 Exa API Key。 */
  saveExaKey(apiKey: string): Promise<WebSearchSnapshot>
}
