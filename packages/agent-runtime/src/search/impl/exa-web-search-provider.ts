// 本文件实现 Exa 网络搜索供应商：免密钥与自有 Key 共用托管 MCP 端点。
import type {
  WebSearchContext,
  WebSearchProvider,
  WebSearchProviderDescriptor,
  WebSearchProviderOptions,
  WebSearchRequest,
  WebSearchSource,
} from '../types.js'
import { DEFAULT_WEB_SEARCH_LIMIT } from '../types.js'
import { callMcpTool, readMcpText } from './web-search-mcp.js'
import { webSearchMalformed } from './web-search-failure.js'

/** 提供商展示名。 */
const PROVIDER_NAME = 'Exa'
/** Exa 托管 MCP 端点；免费额度与自有额度都走这里。 */
const EXA_MCP_URL = 'https://mcp.exa.ai/mcp'
const EXA_SEARCH_TOOL = 'web_search_exa'
const UNKNOWN_PUBLISHED = 'N/A'

/** Exa 网络搜索提供商注册描述符。 */
export const EXA_WEB_SEARCH_PROVIDER = {
  id: 'exa',
  name: PROVIDER_NAME,
  apiKeyUrl: 'https://dashboard.exa.ai/api-keys',
  apiKeyRequired: false,
  create: createExaWebSearchProvider,
} satisfies WebSearchProviderDescriptor

/**
 * 把 Exa 的文本结果拆成标准化来源；缺少地址的块不具备引用价值。
 *
 * @param text MCP 工具返回的结果文本
 * @returns 标准化搜索来源
 */
function parseSources(text: string): WebSearchSource[] {
  const sources: WebSearchSource[] = []
  for (const block of text.split(/\n\n---\n\n/)) {
    const url = block.match(/^URL:\s*(.+)$/m)?.[1]?.trim()
    if (!url) continue
    const titleText = block.match(/^Title:\s*(.+)$/m)?.[1]?.trim()
    const title = titleText && titleText !== UNKNOWN_PUBLISHED ? titleText : url
    const publishedText = block.match(/^Published:\s*(.+)$/m)?.[1]?.trim()
    const publishedAt =
      publishedText && publishedText !== UNKNOWN_PUBLISHED ? publishedText : undefined
    const snippet = block.match(/^(?:Highlights|Text):\s*\n?([\s\S]*)$/m)?.[1]?.trim() ?? ''
    sources.push({
      title,
      url,
      snippet,
      ...(publishedAt === undefined ? {} : { publishedAt }),
    })
  }
  // 文本里出现了结果块标记却一条都没解析出来，说明上游格式变了：
  // 必须报格式错误，不能伪装成「没有搜索结果」。
  if (sources.length === 0 && /\b(?:Title|URL):\s/.test(text)) {
    throw webSearchMalformed(PROVIDER_NAME, 'no result block could be parsed.')
  }
  return sources
}

/**
 * 创建 Exa 网络搜索供应商。
 *
 * @param options API Key 与 fetch 注入
 * @returns 只负责一次搜索请求的供应商
 */
export function createExaWebSearchProvider(
  options: WebSearchProviderOptions,
): WebSearchProvider {
  const apiKey = options.apiKey?.trim() ?? ''
  const hasApiKey = apiKey.length > 0
  const endpoint = new URL(EXA_MCP_URL)
  if (hasApiKey) endpoint.searchParams.set('exaApiKey', apiKey)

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
        url: endpoint.toString(),
        tool: EXA_SEARCH_TOOL,
        arguments: {
          query: request.query,
          numResults: request.limit ?? DEFAULT_WEB_SEARCH_LIMIT,
        },
      })
      return parseSources(readMcpText(PROVIDER_NAME, result))
    },
  }
}
