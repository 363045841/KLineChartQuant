// 本文件是网络搜索共享 HTTP 传输层：统一超时、取消、响应大小限制与失败映射。
import { AgentRuntimeError } from '../../contracts/errors.js'
import { createTimeoutSignal } from '../../http/timeoutSignal.js'
import type { WebSearchSource } from '../types.js'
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
 * 在字节上限内读取响应体文本；超限立即取消流并抛出载荷过大错误。
 *
 * @param response 上游响应
 * @param providerName 提供商展示名
 * @returns 响应体文本
 */
async function readLimitedText(response: Response, providerName: string): Promise<string> {
  const declaredLength = Number(response.headers.get('content-length'))
  if (Number.isFinite(declaredLength) && declaredLength > MAX_SEARCH_RESPONSE_BYTES) {
    throw webSearchPayloadTooLarge(providerName)
  }
  const reader = response.body?.getReader()
  if (!reader) return ''
  const decoder = new TextDecoder()
  let text = ''
  let bytes = 0
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      bytes += value.byteLength
      if (bytes > MAX_SEARCH_RESPONSE_BYTES) {
        await reader.cancel()
        throw webSearchPayloadTooLarge(providerName)
      }
      text += decoder.decode(value, { stream: true })
    }
    return text + decoder.decode()
  } finally {
    reader.releaseLock()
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
  const { signal, timedOut, cleanup } = createTimeoutSignal(
    request.signal,
    SEARCH_TIMEOUT_MS,
    'Web search request timed out.',
  )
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
      text = await readLimitedText(response, request.providerName)
    } catch (error) {
      request.signal.throwIfAborted()
      if (timedOut()) throw webSearchTimeout(request.providerName)
      if (error instanceof AgentRuntimeError) throw error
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

/**
 * 解析 `{ results: [...] }` 结构的搜索 JSON，并校验结果项的公共字段。
 *
 * @param providerName 提供商展示名
 * @param text 响应文本
 * @param snippetField 结果项中的摘要字段名
 * @returns 标准化搜索来源
 */
export function parseJsonSearchResults(
  providerName: string,
  text: string,
  snippetField: 'content' | 'snippet',
): WebSearchSource[] {
  const payload = parseJsonRecord(providerName, text)
  if (!Array.isArray(payload.results)) {
    throw webSearchMalformed(providerName, 'the result has no results list.')
  }
  return payload.results.map((item) => {
    const snippet = isRecord(item) ? item[snippetField] : undefined
    if (
      !isRecord(item) ||
      typeof item.title !== 'string' ||
      typeof item.url !== 'string' ||
      item.url.length === 0 ||
      typeof snippet !== 'string'
    ) {
      throw webSearchMalformed(
        providerName,
        `a result item is missing title, URL, or ${snippetField}.`,
      )
    }
    return {
      title: item.title.trim().length > 0 ? item.title : item.url,
      url: item.url,
      snippet,
    }
  })
}
