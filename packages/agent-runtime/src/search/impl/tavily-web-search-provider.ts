// 本文件实现 Tavily 网络搜索供应商：REST 接口，无 Key 走 keyless 访问模式。
import type {
  WebSearchContext,
  WebSearchProvider,
  WebSearchProviderDescriptor,
  WebSearchProviderOptions,
  WebSearchRequest,
  WebSearchSource,
} from '../types.js'
import { DEFAULT_WEB_SEARCH_LIMIT } from '../types.js'
import { isRecord, webSearchMalformed } from './web-search-failure.js'
import { parseJsonRecord, sendSearchHttpRequest } from './web-search-http.js'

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

/**
 * 解析 Tavily 的 JSON 响应并标准化来源。
 *
 * @param text 响应文本
 * @returns 标准化搜索来源
 */
function parseSources(text: string): WebSearchSource[] {
  const payload = parseJsonRecord(PROVIDER_NAME, text)
  if (!Array.isArray(payload.results)) {
    throw webSearchMalformed(PROVIDER_NAME, 'the result has no results list.')
  }
  return payload.results.map((item) => {
    if (
      !isRecord(item) ||
      typeof item.title !== 'string' ||
      typeof item.url !== 'string' ||
      item.url.length === 0 ||
      typeof item.content !== 'string'
    ) {
      throw webSearchMalformed(PROVIDER_NAME, 'a result item is missing title, URL, or content.')
    }
    return {
      title: item.title.trim().length > 0 ? item.title : item.url,
      url: item.url,
      snippet: item.content,
    }
  })
}

/**
 * 创建 Tavily 网络搜索供应商。
 *
 * @param options API Key 与 fetch 注入
 * @returns 只负责一次搜索请求的供应商
 */
export function createTavilyWebSearchProvider(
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
    async search(
      request: WebSearchRequest,
      context: WebSearchContext,
    ): Promise<readonly WebSearchSource[]> {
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
      return parseSources(response.text)
    },
  }
}
