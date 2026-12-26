/** 网络搜索提供商注册表：宿主、设置迁移、运行时选择与 UI 投影共享同一份提供商定义。 */
import { DEEPSEEK_WEB_SEARCH_PROVIDER } from './impl/deepseek-web-search-provider.js'
import { EXA_WEB_SEARCH_PROVIDER } from './impl/exa-web-search-provider.js'
import { FIRECRAWL_WEB_SEARCH_PROVIDER } from './impl/firecrawl-web-search-provider.js'
import { PARALLEL_WEB_SEARCH_PROVIDER } from './impl/parallel-web-search-provider.js'
import { TAVILY_WEB_SEARCH_PROVIDER } from './impl/tavily-web-search-provider.js'
import { TINYFISH_WEB_SEARCH_PROVIDER } from './impl/tinyfish-web-search-provider.js'
import type { WebSearchProviderDescriptor } from './types.js'

export { DEEPSEEK_WEB_SEARCH_PROVIDER }
export { EXA_WEB_SEARCH_PROVIDER }
export { FIRECRAWL_WEB_SEARCH_PROVIDER }
export { PARALLEL_WEB_SEARCH_PROVIDER }
export { TAVILY_WEB_SEARCH_PROVIDER }
export { TINYFISH_WEB_SEARCH_PROVIDER }

/** 全部内置网络搜索提供商；顺序即 UI 与自动切换候选的展示顺序。 */
export const WEB_SEARCH_PROVIDERS = [
  EXA_WEB_SEARCH_PROVIDER,
  FIRECRAWL_WEB_SEARCH_PROVIDER,
  PARALLEL_WEB_SEARCH_PROVIDER,
  TAVILY_WEB_SEARCH_PROVIDER,
  TINYFISH_WEB_SEARCH_PROVIDER,
  DEEPSEEK_WEB_SEARCH_PROVIDER,
] as const

/** 旧版单提供商文档默认归属的提供商 id。 */
export const LEGACY_WEB_SEARCH_PROVIDER_ID = EXA_WEB_SEARCH_PROVIDER.id

/**
 * 按 id 查找网络搜索提供商描述符。
 *
 * @param providerId 提供商 id
 * @returns 匹配描述符；不存在时返回 undefined
 */
export function findWebSearchProvider(
  providerId: string,
): WebSearchProviderDescriptor | undefined {
  return WEB_SEARCH_PROVIDERS.find((provider) => provider.id === providerId)
}
