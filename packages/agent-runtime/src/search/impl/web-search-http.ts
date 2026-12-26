// 本文件是网络搜索共享 HTTP 传输层：统一超时、取消、响应大小限制与失败映射。
import {
  isRecord,
  webSearchHttpFailure,
  webSearchMalformed,
  webSearchPayloadTooLarge,
  webSearchTimeout,
  webSearchUnreachable,
} from './web-search-failure.js'

/** 单次搜索请求超时。 */
const SEARCH_TIMEOUT_MS = 25_000
/** 单次搜索响应体上限，防止异常上游耗尽宿主内存。 */
const MAX_SEARCH_RESPONSE_BYTES = 256 * 1024

/** 共享搜索 HTTP 请求描述。 */
export interface SearchHttpRequest {
  readonly providerName: string
  readonly hasApiKey: boolean
  readonly fetch: typeof globalThis.fetch
  readonly signal: AbortSignal
  readonly url: string
  readonly headers?: Readonly<Record<string, string>>
  readonly body: string
}

/** 共享搜索 HTTP 响应：已通过状态码与体积校验的文本。 */
export interface SearchHttpResponse {
  readonly text: string
  readonly headers: Headers
}

/**
 * 合并调用方取消信号与单次请求超时信号。
 *
 * @param parent 调用方提供的取消信号
 * @returns 合并信号、超时状态读取函数与资源清理函数
 */
function timeoutSignal(parent: AbortSignal): {
  readonly signal: AbortSignal
  readonly timedOut: () => boolean
  readonly cleanup: () => void
} {
  const controller = new AbortController()
  let timeout = false
  const abortFromParent = () => controller.abort(parent.reason)
  if (parent.aborted) abortFromParent()
  else parent.addEventListener('abort', abortFromParent, { once: true })
  // 使用独立控制器区分调用方取消和主动超时，避免把超时误报为取消。
  const timer = setTimeout(() => {
    timeout = true
    controller.abort(new DOMException('Web search request timed out.', 'TimeoutError'))
  }, SEARCH_TIMEOUT_MS)
  return {
    signal: controller.signal,
    timedOut: () => timeout,
    cleanup: () => {
      clearTimeout(timer)
      parent.removeEventListener('abort', abortFromParent)
    },
  }
}

/**
 * 发送一次搜索 HTTP 请求并统一处理取消、超时、大小与状态错误。
 *
 * @param request 请求描述
 * @returns 校验后的响应文本与响应头
 */
export async function sendSearchHttpRequest(
  request: SearchHttpRequest,
): Promise<SearchHttpResponse> {
  const { signal, timedOut, cleanup } = timeoutSignal(request.signal)
  const headers = {
    'Content-Type': 'application/json',
    ...(request.headers ?? {}),
  }
  try {
    let response: Response
    try {
      response = await request.fetch(request.url, {
        method: 'POST',
        headers,
        body: request.body,
        signal,
      })
    } catch (error) {
      request.signal.throwIfAborted()
      if (timedOut()) throw webSearchTimeout(request.providerName)
      throw webSearchUnreachable(request.providerName, error)
    }

    request.signal.throwIfAborted()

    let text: string
    try {
      text = await response.text()
    } catch (error) {
      request.signal.throwIfAborted()
      if (timedOut()) throw webSearchTimeout(request.providerName)
      throw webSearchUnreachable(request.providerName, error)
    }
    request.signal.throwIfAborted()

    if (!response.ok) {
      const raw = text.trim()
      throw webSearchHttpFailure(response.status, {
        providerName: request.providerName,
        hasApiKey: request.hasApiKey,
        ...(raw.length === 0 ? {} : { raw }),
      })
    }
    if (new TextEncoder().encode(text).byteLength > MAX_SEARCH_RESPONSE_BYTES) {
      throw webSearchPayloadTooLarge(request.providerName)
    }
    return { text, headers: response.headers }
  } finally {
    cleanup()
  }
}

/**
 * 把响应文本解析为 JSON 对象；格式不符时报告格式错误。
 *
 * @param providerName 提供商展示名
 * @param text 响应文本
 * @returns JSON 对象
 */
export function parseJsonRecord(
  providerName: string,
  text: string,
): Record<string, unknown> {
  let payload: unknown
  try {
    payload = JSON.parse(text)
  } catch {
    throw webSearchMalformed(providerName, 'the body is not JSON.')
  }
  if (!isRecord(payload)) throw webSearchMalformed(providerName, 'the body is not a JSON object.')
  return payload
}
