// 网络搜索测试共享构造：MCP/JSON 响应、调用上下文与失败提取，避免各测试重复造替身。
import { AgentRuntimeError } from '../../contracts/errors.js'

/** 单次搜索调用上下文。 */
export const searchContext = {
  signal: new AbortController().signal,
  sessionId: 'session-1',
}

/** 构造 MCP 的 SSE 响应。 */
export function sseResponse(payload: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(`event: message\ndata: ${JSON.stringify(payload)}\n\n`, {
    status,
    headers: { 'Content-Type': 'text/event-stream', ...headers },
  })
}

/** 构造普通 JSON 响应。 */
export function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

/** 构造 tools/call 的 MCP result 信封。 */
export function resultEnvelope(result: Record<string, unknown>): unknown {
  return { jsonrpc: '2.0', id: 1, result }
}

/** 构造只含一个文本块的 MCP 成功或错误信封。 */
export function textEnvelope(text: string, isError = false): unknown {
  return resultEnvelope({
    content: [{ type: 'text', text }],
    ...(isError ? { isError: true } : {}),
  })
}

const FIRE_CRAWL_RESULT = JSON.stringify({
  success: true,
  data: {
    web: [
      { url: 'https://example.com/fire', title: 'Fire result', description: 'Fire snippet' },
    ],
  },
})

/** 构造 Firecrawl 成功响应，供提供商解析与故障转移测试共用。 */
export function fireCrawlSuccess(): Response {
  return sseResponse(textEnvelope(FIRE_CRAWL_RESULT))
}

/** 判断错误是否带运行时错误契约。 */
export function isAgentRuntimeError(value: unknown): value is AgentRuntimeError {
  return value instanceof AgentRuntimeError
}

/** 取一次调用的失败原因；成功则让用例自身失败。 */
export async function rejectionOf(promise: Promise<unknown>): Promise<unknown> {
  let failure: unknown
  let resolved = false
  try {
    await promise
    resolved = true
  } catch (error) {
    failure = error
  }
  if (resolved) throw new Error('Expected the operation to fail.')
  return failure
}
