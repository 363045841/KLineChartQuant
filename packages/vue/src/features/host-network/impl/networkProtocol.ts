/**
 * 宿主网络桥协议：校验 Kotlin 回执并编码 Web 发往宿主网络的 HTTP 与 SSE 命令。
 */
import { isRecord } from '@vue-src/features/host-bridge/impl/protocol.js'
import { SHELL_PROTOCOL_VERSION } from '@vue-src/features/host-bridge/types.js'

/** 宿主网络失败分类；network 保留原生网络错误的重试语义。 */
export type HostNetworkErrorKind = 'network' | 'policy' | 'internal'

/** 宿主网络回执；requestId 用于关联 Web 侧的在途请求或事件流。 */
export type HostNetworkEvent =
  | {
      readonly type: 'http.response'
      readonly requestId: string
      readonly status: number
      readonly statusText: string
      readonly body: string
    }
  | {
      readonly type: 'http.error'
      readonly requestId: string
      readonly kind: HostNetworkErrorKind
      readonly message: string
    }
  | { readonly type: 'stream.opened'; readonly requestId: string }
  | { readonly type: 'stream.data'; readonly requestId: string; readonly data: string }
  | { readonly type: 'stream.error'; readonly requestId: string; readonly message: string }

/** 校验失败分类取值。 */
function isErrorKind(value: unknown): value is HostNetworkErrorKind {
  return value === 'network' || value === 'policy' || value === 'internal'
}

/** 校验请求标识：非空字符串且长度有限。 */
function isRequestId(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= 64
}

/**
 * 编码单次 HTTP 请求命令。
 *
 * @param requestId - 请求标识
 * @param url - 完整目标 URL
 * @param method - 大写 HTTP 方法
 * @param headers - 扁平请求头
 * @param body - 可选文本正文
 * @returns 协议 JSON 字符串
 */
export function encodeHttpRequestMessage(
  requestId: string,
  url: string,
  method: string,
  headers: Readonly<Record<string, string>>,
  body?: string,
): string {
  const message: Record<string, unknown> = {
    v: SHELL_PROTOCOL_VERSION,
    type: 'http.request',
    requestId,
    url,
    method,
    headers,
  }
  if (body !== undefined) message.body = body
  return JSON.stringify(message)
}

/**
 * 编码取消单次 HTTP 请求命令。
 *
 * @param requestId - 请求标识
 * @returns 协议 JSON 字符串
 */
export function encodeHttpAbortMessage(requestId: string): string {
  return JSON.stringify({
    v: SHELL_PROTOCOL_VERSION,
    type: 'http.abort',
    requestId,
  })
}

/**
 * 编码打开 SSE 连接命令。
 *
 * @param requestId - 请求标识
 * @param url - 完整 SSE 地址
 * @returns 协议 JSON 字符串
 */
export function encodeStreamOpenMessage(requestId: string, url: string): string {
  return JSON.stringify({
    v: SHELL_PROTOCOL_VERSION,
    type: 'stream.open',
    requestId,
    url,
  })
}

/**
 * 编码主动关闭 SSE 连接命令。
 *
 * @param requestId - 请求标识
 * @returns 协议 JSON 字符串
 */
export function encodeStreamCloseMessage(requestId: string): string {
  return JSON.stringify({
    v: SHELL_PROTOCOL_VERSION,
    type: 'stream.close',
    requestId,
  })
}

/**
 * 解析宿主发回的网络事件；版本、类型或字段不合法时返回 null 由调用方忽略。
 *
 * @param raw - 消息事件携带的原始数据
 * @returns 归一化后的网络事件或 null
 */
export function parseHostNetworkMessage(raw: unknown): HostNetworkEvent | null {
  if (typeof raw !== 'string') return null
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return null
  }
  if (!isRecord(parsed)) return null
  if (parsed.v !== SHELL_PROTOCOL_VERSION) return null
  const requestId = parsed.requestId
  if (!isRequestId(requestId)) return null
  switch (parsed.type) {
    case 'http.response': {
      const status = parsed.status
      if (!Number.isInteger(status) || typeof status !== 'number' || status < 100 || status > 599) {
        return null
      }
      if (typeof parsed.statusText !== 'string' || typeof parsed.body !== 'string') return null
      return {
        type: 'http.response',
        requestId,
        status,
        statusText: parsed.statusText,
        body: parsed.body,
      }
    }
    case 'http.error': {
      if (!isErrorKind(parsed.kind) || typeof parsed.message !== 'string') return null
      return { type: 'http.error', requestId, kind: parsed.kind, message: parsed.message }
    }
    case 'stream.opened':
      return { type: 'stream.opened', requestId }
    case 'stream.data':
      if (typeof parsed.data !== 'string') return null
      return { type: 'stream.data', requestId, data: parsed.data }
    case 'stream.error':
      if (typeof parsed.message !== 'string') return null
      return { type: 'stream.error', requestId, message: parsed.message }
    default:
      return null
  }
}
