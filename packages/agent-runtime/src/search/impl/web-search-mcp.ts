// 本文件封装网络搜索共用的 MCP 请求、响应解析与会话初始化。
import {
  isRecord,
  webSearchMalformed,
  webSearchRpcFailure,
  webSearchToolFailure,
} from './web-search-failure.js'
import type {
  WebSearchProvider,
  WebSearchProviderDescriptor,
  WebSearchRequest,
  WebSearchSource,
} from '../types.js'
import { sendSearchHttpRequest } from './web-search-http.js'

/** MCP 流式响应要求的 Accept 值。 */
const MCP_ACCEPT = 'application/json, text/event-stream'

/** MCP 请求共享上下文。 */
interface McpRequestBase {
  readonly providerName: string
  readonly hasApiKey: boolean
  readonly fetch: typeof globalThis.fetch
  readonly signal: AbortSignal
  readonly url: string
  readonly headers?: Readonly<Record<string, string>>
}

/** 一次 tools/call 请求描述。 */
interface McpToolCallRequest extends McpRequestBase {
  readonly tool: string
  readonly arguments: Record<string, unknown>
}

/** MCP 响应的结果对象。 */
type McpToolResult = Record<string, unknown>

/**
 * 解析一条 JSON-RPC 响应；通知、请求与无效消息返回 undefined。
 *
 * @param context 提供商失败上下文
 * @param text 单条 JSON 文本
 * @returns MCP result 对象
 */
function parseEnvelopeMessage(
  context: { readonly providerName: string; readonly hasApiKey: boolean },
  text: string,
): McpToolResult | undefined {
  let payload: unknown
  try {
    payload = JSON.parse(text)
  } catch {
    return undefined
  }
  if (!isRecord(payload)) return undefined
  if ('method' in payload) return undefined
  if (isRecord(payload.error)) {
    const message =
      typeof payload.error.message === 'string' ? payload.error.message : 'Unknown MCP error.'
    throw webSearchRpcFailure(message, context)
  }
  if (!('result' in payload)) return undefined
  if (!isRecord(payload.result)) {
    throw webSearchMalformed(context.providerName, 'the MCP result is not an object.')
  }
  return payload.result
}

/**
 * 解析同步 JSON 或 SSE 响应体中的 MCP result。
 *
 * @param context 提供商失败上下文
 * @param body 响应体文本
 * @returns MCP result 对象
 */
function readMcpResult(
  context: { readonly providerName: string; readonly hasApiKey: boolean },
  body: string,
): McpToolResult {
  const trimmed = body.trim()
  if (trimmed.startsWith('{')) {
    const direct = parseEnvelopeMessage(context, trimmed)
    if (direct) return direct
  }
  for (const line of body.split('\n')) {
    if (!line.startsWith('data: ')) continue
    const data = line.slice('data: '.length).trim()
    if (data.length === 0) continue
    const candidate = parseEnvelopeMessage(context, data)
    if (candidate) return candidate
  }
  throw webSearchMalformed(context.providerName, 'the body is not a JSON-RPC response.')
}

/**
 * 拼接 MCP result 的文本内容块。
 *
 * @param providerName 提供商展示名
 * @param result MCP result 对象
 * @returns 文本内容
 */
export function readMcpText(providerName: string, result: McpToolResult): string {
  if (!Array.isArray(result.content)) {
    throw webSearchMalformed(providerName, 'the tool result has no content.')
  }
  const parts: string[] = []
  for (const item of result.content) {
    if (!isRecord(item)) continue
    if (item.type !== 'text' || typeof item.text !== 'string') continue
    parts.push(item.text)
  }
  return parts.join('\n')
}

/**
 * 从工具错误结果中尽力提取正文，用于生成失败诊断。
 *
 * @param result MCP result 对象
 * @returns 文本正文；非文本块忽略
 */
function errorText(result: McpToolResult): string {
  if (!Array.isArray(result.content)) return ''
  const parts: string[] = []
  for (const item of result.content) {
    if (isRecord(item) && item.type === 'text' && typeof item.text === 'string') {
      parts.push(item.text)
    }
  }
  return parts.join('\n')
}

/**
 * 调用一次 MCP tools/call；工具级 isError 与协议错误统一映射为运行时错误。
 *
 * @param request 工具调用描述
 * @returns MCP result 对象
 */
export async function callMcpTool(request: McpToolCallRequest): Promise<McpToolResult> {
  const context = { providerName: request.providerName, hasApiKey: request.hasApiKey }
  const response = await sendSearchHttpRequest({
    providerName: request.providerName,
    hasApiKey: request.hasApiKey,
    fetch: request.fetch,
    signal: request.signal,
    url: request.url,
    headers: { Accept: MCP_ACCEPT, ...(request.headers ?? {}) },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: { name: request.tool, arguments: request.arguments },
    }),
  })
  const result = readMcpResult(context, response.text)
  if (result.isError === true) {
    throw webSearchToolFailure(errorText(result), context)
  }
  return result
}

/**
 * 创建 Bearer Token 鉴权的 MCP 搜索提供商；无 Key 时按免密钥模式直连。
 *
 * @param config 提供商元数据、工具参数与结果解析
 * @returns 描述符使用的提供商工厂
 */
export function createBearerMcpSearchProvider(config: {
  readonly providerName: string
  readonly url: string
  readonly tool: string
  readonly arguments: (request: WebSearchRequest) => Record<string, unknown>
  readonly parse: (result: Record<string, unknown>) => readonly WebSearchSource[]
}): WebSearchProviderDescriptor['create'] {
  return (options): WebSearchProvider => {
    const apiKey = options.apiKey?.trim() ?? ''
    const hasApiKey = apiKey.length > 0
    const headers = hasApiKey ? { Authorization: `Bearer ${apiKey}` } : undefined
    return {
      async search(request, context) {
        const result = await callMcpTool({
          providerName: config.providerName,
          hasApiKey,
          fetch: options.fetch,
          signal: context.signal,
          url: config.url,
          ...(headers === undefined ? {} : { headers }),
          tool: config.tool,
          arguments: config.arguments(request),
        })
        return config.parse(result)
      },
    }
  }
}

/**
 * 建立需要会话的 MCP 连接：initialize 取得会话标识并发送 initialized 通知。
 *
 * @param request 会话初始化上下文
 * @returns 上游返回的 Mcp-Session-Id
 */
export async function initializeMcpSession(request: McpRequestBase): Promise<string> {
  const context = { providerName: request.providerName, hasApiKey: request.hasApiKey }
  const baseHeaders = { Accept: MCP_ACCEPT, ...(request.headers ?? {}) }
  const response = await sendSearchHttpRequest({
    providerName: request.providerName,
    hasApiKey: request.hasApiKey,
    fetch: request.fetch,
    signal: request.signal,
    url: request.url,
    headers: baseHeaders,
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: {
        protocolVersion: '2025-06-18',
        capabilities: {},
        clientInfo: { name: 'klinechart-quant', version: '1.0' },
      },
    }),
  })
  readMcpResult(context, response.text)
  const session = response.headers.get('mcp-session-id')
  if (session === null || session.length === 0) {
    throw webSearchMalformed(
      request.providerName,
      'MCP initialize did not return an Mcp-Session-Id header.',
    )
  }
  await sendSearchHttpRequest({
    providerName: request.providerName,
    hasApiKey: request.hasApiKey,
    fetch: request.fetch,
    signal: request.signal,
    url: request.url,
    headers: { ...baseHeaders, 'Mcp-Session-Id': session },
    body: JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }),
  })
  return session
}
