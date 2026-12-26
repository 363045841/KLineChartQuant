// 本文件实现 TinyFish 网络搜索供应商：走 MCP，Key 模式需要先建立会话。
import type {
  WebSearchContext,
  WebSearchProvider,
  WebSearchProviderDescriptor,
  WebSearchProviderOptions,
  WebSearchRequest,
  WebSearchSource,
} from '../types.js'
import { isRecord, webSearchMalformed } from './web-search-failure.js'
import { parseJsonRecord } from './web-search-http.js'
import { callMcpTool, initializeMcpSession, readMcpText } from './web-search-mcp.js'

/** 提供商展示名。 */
const PROVIDER_NAME = 'TinyFish'
const TINYFISH_MCP_URL = 'https://agent.tinyfish.ai/mcp'
const TINYFISH_SEARCH_TOOL = 'search'

/** TinyFish 网络搜索提供商注册描述符。 */
export const TINYFISH_WEB_SEARCH_PROVIDER = {
  id: 'tinyfish',
  name: PROVIDER_NAME,
  apiKeyUrl: 'https://agent.tinyfish.ai/',
  apiKeyRequired: false,
  create: createTinyfishWebSearchProvider,
} satisfies WebSearchProviderDescriptor

/**
 * 解析 TinyFish 的 JSON 文本结果并标准化来源。
 *
 * @param text MCP 文本块中的 JSON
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
      typeof item.snippet !== 'string'
    ) {
      throw webSearchMalformed(PROVIDER_NAME, 'a result item is missing title, URL, or snippet.')
    }
    return {
      title: item.title.trim().length > 0 ? item.title : item.url,
      url: item.url,
      snippet: item.snippet,
    }
  })
}

/**
 * 创建 TinyFish 网络搜索供应商。
 *
 * @param options API Key 与 fetch 注入
 * @returns 只负责一次搜索请求的供应商
 */
export function createTinyfishWebSearchProvider(
  options: WebSearchProviderOptions,
): WebSearchProvider {
  const apiKey = options.apiKey?.trim() ?? ''
  const hasApiKey = apiKey.length > 0
  const headers: Record<string, string> = hasApiKey
    ? { 'X-API-Key': apiKey }
    : { 'X-TinyFish-Access-Mode': 'keyless' }

  return {
    async search(
      request: WebSearchRequest,
      context: WebSearchContext,
    ): Promise<readonly WebSearchSource[]> {
      // Key 模式被上游要求带 initialize 返回的 Mcp-Session-Id；免密钥模式不需要握手。
      const session = hasApiKey
        ? await initializeMcpSession({
            providerName: PROVIDER_NAME,
            hasApiKey,
            fetch: options.fetch,
            signal: context.signal,
            url: TINYFISH_MCP_URL,
            headers,
          })
        : undefined
      const result = await callMcpTool({
        providerName: PROVIDER_NAME,
        hasApiKey,
        fetch: options.fetch,
        signal: context.signal,
        url: TINYFISH_MCP_URL,
        headers:
          session === undefined ? headers : { ...headers, 'Mcp-Session-Id': session },
        tool: TINYFISH_SEARCH_TOOL,
        arguments: { query: request.query },
      })
      return parseSources(readMcpText(PROVIDER_NAME, result))
    },
  }
}
