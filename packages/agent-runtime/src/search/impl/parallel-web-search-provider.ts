// 本文件实现 Parallel 网络搜索供应商：走托管 MCP，优先读取 structuredContent。
import type {
  WebSearchContext,
  WebSearchProvider,
  WebSearchProviderDescriptor,
  WebSearchProviderOptions,
  WebSearchRequest,
  WebSearchSource,
} from '../types.js'
import { isRecord, webSearchMalformed } from './web-search-failure.js'
import { callMcpTool } from './web-search-mcp.js'

/** 提供商展示名。 */
const PROVIDER_NAME = 'Parallel'
const PARALLEL_MCP_URL = 'https://search.parallel.ai/mcp'
const PARALLEL_SEARCH_TOOL = 'web_search'

/** Parallel 网络搜索提供商注册描述符。 */
export const PARALLEL_WEB_SEARCH_PROVIDER = {
  id: 'parallel',
  name: PROVIDER_NAME,
  apiKeyUrl: 'https://platform.parallel.ai/',
  apiKeyRequired: false,
  create: createParallelWebSearchProvider,
} satisfies WebSearchProviderDescriptor

/**
 * 从 structuredContent 提取并标准化来源。
 *
 * @param result MCP result 对象
 * @returns 标准化搜索来源
 */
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

/**
 * 创建 Parallel 网络搜索供应商。
 *
 * @param options API Key 与 fetch 注入
 * @returns 只负责一次搜索请求的供应商
 */
export function createParallelWebSearchProvider(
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
        url: PARALLEL_MCP_URL,
        ...(hasApiKey ? { headers } : {}),
        tool: PARALLEL_SEARCH_TOOL,
        arguments: {
          objective: request.query,
          search_queries: [request.query],
        },
      })
      return parseSources(result)
    },
  }
}
