// 本文件实现 Firecrawl 网络搜索供应商：走托管 MCP，解析文本内嵌 JSON 结果。
import type {
  WebSearchContext,
  WebSearchProvider,
  WebSearchProviderDescriptor,
  WebSearchProviderOptions,
  WebSearchRequest,
  WebSearchSource,
} from '../types.js'
import { DEFAULT_WEB_SEARCH_LIMIT } from '../types.js'
import { isRecord, webSearchMalformed, webSearchProviderError } from './web-search-failure.js'
import { parseJsonRecord } from './web-search-http.js'
import { callMcpTool, readMcpText } from './web-search-mcp.js'

/** 提供商展示名。 */
const PROVIDER_NAME = 'Firecrawl'
const FIRECRAWL_MCP_URL = 'https://mcp.firecrawl.dev/v2/mcp'
const FIRECRAWL_SEARCH_TOOL = 'firecrawl_search'

/** Firecrawl 网络搜索提供商注册描述符。 */
export const FIRECRAWL_WEB_SEARCH_PROVIDER = {
  id: 'firecrawl',
  name: PROVIDER_NAME,
  apiKeyUrl: 'https://www.firecrawl.dev/app/api-keys',
  apiKeyRequired: false,
  create: createFirecrawlWebSearchProvider,
} satisfies WebSearchProviderDescriptor

/**
 * 解析 Firecrawl 的 JSON 结果并标准化来源。
 *
 * @param text MCP 文本块中的 JSON
 * @returns 标准化搜索来源
 */
function parseSources(text: string): WebSearchSource[] {
  const payload = parseJsonRecord(PROVIDER_NAME, text)
  if (payload.success !== true) {
    throw webSearchProviderError(PROVIDER_NAME, `${PROVIDER_NAME} web search failed.`, text)
  }
  if (!isRecord(payload.data) || !Array.isArray(payload.data.web)) {
    throw webSearchMalformed(PROVIDER_NAME, 'the result has no data.web list.')
  }
  return payload.data.web.map((item) => {
    if (!isRecord(item) || typeof item.url !== 'string' || item.url.length === 0) {
      throw webSearchMalformed(PROVIDER_NAME, 'a result item has no valid URL.')
    }
    const titleText = typeof item.title === 'string' ? item.title.trim() : ''
    const snippet = typeof item.description === 'string' ? item.description : ''
    return {
      title: titleText.length > 0 ? titleText : item.url,
      url: item.url,
      snippet,
    }
  })
}

/**
 * 创建 Firecrawl 网络搜索供应商。
 *
 * @param options API Key 与 fetch 注入
 * @returns 只负责一次搜索请求的供应商
 */
export function createFirecrawlWebSearchProvider(
  options: WebSearchProviderOptions,
): WebSearchProvider {
  const apiKey = options.apiKey?.trim() ?? ''
  const hasApiKey = apiKey.length > 0
  const headers: Record<string, string> = {}
  if (hasApiKey) headers.Authorization = `Bearer ${apiKey}`

  return {
    async search(
      request: WebSearchRequest,
      context: WebSearchContext,
    ): Promise<readonly WebSearchSource[]> {
      const result = await callMcpTool({
        providerName: PROVIDER_NAME,
        hasApiKey,
        fetch: options.fetch,
        signal: context.signal,
        url: FIRECRAWL_MCP_URL,
        ...(hasApiKey ? { headers } : {}),
        tool: FIRECRAWL_SEARCH_TOOL,
        arguments: {
          query: request.query,
          limit: request.limit ?? DEFAULT_WEB_SEARCH_LIMIT,
        },
      })
      return parseSources(readMcpText(PROVIDER_NAME, result))
    },
  }
}
