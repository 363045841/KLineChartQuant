// 本文件实现 Tavily 网络搜索供应商：REST 接口，无 Key 走 keyless 访问模式。
import type {
  WebSearchProvider,
  WebSearchProviderDescriptor,
  WebSearchProviderOptions,
} from '../types.js'
import { DEFAULT_WEB_SEARCH_LIMIT } from '../types.js'
import { parseJsonSearchResults, sendSearchHttpRequest } from './web-search-http.js'

/** 提供商展示名。 */
const PROVIDER_NAME = 'Tavily'
const TAVILY_SEARCH_URL = 'https://api.tavily.com/search'

/** Tavily 网络搜索提供商注册描述符。 */
export const TAVILY_WEB_SEARCH_PROVIDER = {
  id: 'tavily',
  name: PROVIDER_NAME,
  apiKeyUrl: 'https://app.tavily.com/home',
  apiKeyRequired: false,
  create: createTavilyWebSearchProvider,
} satisfies WebSearchProviderDescriptor

/** 创建 Tavily 网络搜索供应商。 */
function createTavilyWebSearchProvider(
  options: WebSearchProviderOptions,
): WebSearchProvider {
  const apiKey = options.apiKey?.trim() ?? ''
  const hasApiKey = apiKey.length > 0
  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...(hasApiKey
      ? { Authorization: `Bearer ${apiKey}` }
      : { 'X-Tavily-Access-Mode': 'keyless' }),
  }

  return {
    async search(request, context) {
      const response = await sendSearchHttpRequest({
        providerName: PROVIDER_NAME,
        hasApiKey,
        fetch: options.fetch,
        signal: context.signal,
        url: TAVILY_SEARCH_URL,
        headers,
        body: JSON.stringify({
          query: request.query,
          search_depth: 'basic',
          chunks_per_source: 3,
          max_results: request.limit ?? DEFAULT_WEB_SEARCH_LIMIT,
        }),
      })
      return parseJsonSearchResults(PROVIDER_NAME, response.text, 'content')
    },
  }
}
