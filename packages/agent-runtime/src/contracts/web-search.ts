// 网络搜索提供商域契约：管理提供商状态、凭据视图与来源选择；密钥本身永不出宿主。
import type { WebSearchSelection } from '../search/types.js'

export type { WebSearchSelection }

/** 单个网络搜索提供商的只读视图。 */
export interface WebSearchProviderView {
  readonly id: string
  readonly name: string
  /** 用户申请 API Key 的提供商官方页面。 */
  readonly apiKeyUrl: string
  /** 是否必须保存 API Key 才能使用。 */
  readonly apiKeyRequired: boolean
  readonly apiKeyConfigured: boolean
}

/**
 * 判断提供商在当前凭据状态与能力下是否可用。
 *
 * @param provider 提供商能力与当前凭据状态
 * @returns 免密钥提供商始终可用，必需 Key 的提供商必须已保存 Key
 */
export function isWebSearchProviderUsable(
  provider: Pick<WebSearchProviderView, 'apiKeyRequired' | 'apiKeyConfigured'>,
): boolean {
  return !provider.apiKeyRequired || provider.apiKeyConfigured
}

/** 网络搜索提供商状态的只读投影。 */
export interface WebSearchProviderSnapshot {
  readonly providers: readonly WebSearchProviderView[]
  readonly selection: WebSearchSelection
}

/** 网络搜索提供商管理 API；空 API Key 表示清除该提供商已保存凭据。 */
export interface WebSearchProviderAdmin {
  /** 读取当前网络搜索提供商列表、配置状态与选择。 */
  readWebSearchProvider(): Promise<WebSearchProviderSnapshot>
  /** 保存或清除指定网络搜索提供商的 API Key。 */
  saveWebSearchProviderApiKey(
    providerId: string,
    apiKey: string,
  ): Promise<WebSearchProviderSnapshot>
  /** 切换搜索来源选择；选择需要 Key 的提供商前必须先保存 Key。 */
  selectWebSearchProvider(selection: WebSearchSelection): Promise<WebSearchProviderSnapshot>
}
