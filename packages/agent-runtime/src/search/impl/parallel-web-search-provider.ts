// 本文件实现 Parallel 网络搜索供应商：走托管 MCP，优先读取 structuredContent。
import type { WebSearchProviderDescriptor, WebSearchSource } from '../types.js'
import { isRecord, webSearchMalformed } from './web-search-failure.js'
import { createBearerMcpSearchProvider } from './web-search-mcp.js'

/** 提供商展示名。 */
const PROVIDER_NAME = 'Parallel'
const PARALLEL_MCP_URL = 'https://search.parallel.ai/mcp'
const PARALLEL_SEARCH_TOOL = 'web_search'

/** 从 structuredContent 提取并标准化来源。 */
function parseSources(result: Record<string, unknown>): WebSearchSource[] {
  const structured = result.structuredContent
  if (!isRecord(structured) || !Array.isArray(structured.results)) {
    throw webSearchMalformed(PROVIDER_NAME, 'the result has no structuredContent.results list.')
  }
  return structured.results.map((item) => {
    if (!isRecord(item) || typeof item.url !== 'string' || item.url.length === 0) {
      throw webSearchMalformed(PROVIDER_NAME, 'a result item has no valid URL.')
    }
    const titleText = typeof item.title === 'string' ? item.title.trim() : ''
    const publishDate = typeof item.publish_date === 'string' ? item.publish_date.trim() : ''
    if (
      !Array.isArray(item.excerpts) ||
      item.excerpts.some((excerpt) => typeof excerpt !== 'string')
    ) {
      throw webSearchMalformed(PROVIDER_NAME, 'a result item has no valid excerpts.')
    }
    const snippets = item.excerpts.filter((excerpt): excerpt is string => excerpt.length > 0)
    return {
      title: titleText.length > 0 ? titleText : item.url,
      url: item.url,
      snippet: snippets.join('\n\n'),
      ...(publishDate.length > 0 ? { publishedAt: publishDate } : {}),
    }
  })
}

/** Parallel 网络搜索提供商注册描述符。 */
export const PARALLEL_WEB_SEARCH_PROVIDER = {
  id: 'parallel',
  name: PROVIDER_NAME,
  apiKeyUrl: 'https://platform.parallel.ai/',
  apiKeyRequired: false,
  create: createBearerMcpSearchProvider({
    providerName: PROVIDER_NAME,
    url: PARALLEL_MCP_URL,
    tool: PARALLEL_SEARCH_TOOL,
    arguments: (request) => ({
      objective: request.query,
      search_queries: [request.query],
    }),
    parse: (result) => parseSources(result),
  }),
} satisfies WebSearchProviderDescriptor
