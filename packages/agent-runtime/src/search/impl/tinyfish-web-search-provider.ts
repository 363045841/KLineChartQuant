// 本文件实现 TinyFish 网络搜索供应商：走 MCP，Key 模式需要先建立会话。
import type {
  WebSearchProvider,
  WebSearchProviderDescriptor,
  WebSearchProviderOptions,
} from '../types.js'
import { parseJsonSearchResults } from './web-search-http.js'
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

/** 创建 TinyFish 网络搜索供应商。 */
function createTinyfishWebSearchProvider(
  options: WebSearchProviderOptions,
): WebSearchProvider {
  const apiKey = options.apiKey?.trim() ?? ''
  const hasApiKey = apiKey.length > 0
  const headers: Record<string, string> = hasApiKey
    ? { 'X-API-Key': apiKey }
    : { 'X-TinyFish-Access-Mode': 'keyless' }

  return {
    async search(request, context) {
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
      return parseJsonSearchResults(
        PROVIDER_NAME,
        readMcpText(PROVIDER_NAME, result),
        'snippet',
      )
    },
  }
}
