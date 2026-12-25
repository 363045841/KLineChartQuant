// OpenAI-compatible Provider 的 HTTP 传输：URL 归一化、超时取消、重试、JSON 解析与脱敏诊断。

import { AGENT_RUNTIME_ERROR_CODES } from '@363045841yyt/klinechart-core'
import { AgentRuntimeError, toAgentRuntimeError } from '../contracts/errors.js'
import { emitProviderDiagnostic } from './diagnostics.js'
import { parseProviderErrorDetails, providerFailureError } from './failure.js'
import type { ProviderDiagnostic, ProviderRuntime } from './types.js'

const DEFAULT_TIMEOUT_MS = 30_000
// 目录请求同样不自动重试：失败即返回，交给用户手动重试。
const DEFAULT_MAX_RETRIES = 0
const DEFAULT_MAX_RETRY_DELAY_MS = 60_000

/** Provider JSON 请求的可注入运行参数。 */
export interface ProviderHttpOptions {
  fetch: typeof globalThis.fetch
  runtime: ProviderRuntime
  now: () => number
  sleep: (milliseconds: number, signal?: AbortSignal) => Promise<void>
  timeoutMs?: number
  maxRetries?: number
  maxRetryDelayMs?: number
  signal?: AbortSignal
  stage?: ProviderDiagnostic['stage']
  diagnostics?: (diagnostic: ProviderDiagnostic) => void
}

/**
 * 校验并标准化 Provider API 根地址。
 *
 * @param value 用户输入的 Provider 地址。
 * @returns 不带末尾斜杠的 HTTP(S) 地址。
 * @throws {AgentRuntimeError} 地址包含不支持的协议、认证信息或查询片段时抛出。
 */
export function normalizeProviderBaseUrl(value: string): string {
  let url: URL
  try {
    url = new URL(value.trim())
  } catch {
    throw new AgentRuntimeError(
      AGENT_RUNTIME_ERROR_CODES.INVALID_PAYLOAD,
      'The Provider Base URL is invalid.',
    )
  }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
    throw new AgentRuntimeError(
      AGENT_RUNTIME_ERROR_CODES.INVALID_PAYLOAD,
      'The Provider Base URL is invalid.',
    )
  }
  if (url.search || url.hash) {
    throw new AgentRuntimeError(
      AGENT_RUNTIME_ERROR_CODES.INVALID_PAYLOAD,
      'The Provider Base URL cannot contain a query or fragment.',
    )
  }
  url.pathname = url.pathname.replace(/\/+$/, '') || '/'
  return url.toString().replace(/\/$/, '')
}

/**
 * 将 Retry-After 响应头解析为等待毫秒数。
 *
 * @param value Retry-After 的秒数或 HTTP 日期值。
 * @param now 当前时间，用于解析 HTTP 日期。
 * @returns 等待毫秒数；无法解析时返回 undefined。
 */
export function parseRetryAfter(value: string | null, now = Date.now()): number | undefined {
  if (!value) return undefined
  const seconds = Number(value)
  // 数值形式的 Retry-After 必须在这里收敛：负数不能落到下面的日期分支，
  // 否则 `Date.parse('-5')` 会当成年份解析成功并返回一个久远的时间戳。
  if (Number.isFinite(seconds)) return seconds >= 0 ? Math.round(seconds * 1_000) : undefined
  const at = Date.parse(value)
  if (!Number.isFinite(at)) return undefined
  return Math.max(0, at - now)
}

/** 判断状态码是否允许按 Provider 协议重试。 */
function shouldRetry(status: number): boolean {
  return status === 429 || status >= 500
}

/**
 * 移除 URL 中可能泄漏认证信息的字段，供诊断日志使用。
 *
 * @param value 原始请求地址。
 * @returns 可安全记录的地址。
 */
export function redactProviderUrl(value: string): string {
  const url = new URL(value)
  url.username = ''
  url.password = ''
  url.search = ''
  url.hash = ''
  return url.toString()
}

/**
 * 提取无法解析响应体的非敏感形态信息。
 *
 * @param body 原始响应体文本。
 * @returns 用于诊断的字节数和内容形态。
 */
function malformedBodyDetails(
  body: string,
): Pick<ProviderDiagnostic, 'responseBodyBytes' | 'responseBodyShape'> {
  const firstContent = body.trimStart().toLowerCase()
  const responseBodyShape =
    firstContent.length === 0
      ? 'empty'
      : firstContent.startsWith('data:')
        ? 'sse'
        : firstContent.startsWith('<!doctype html') || firstContent.startsWith('<html')
          ? 'html'
          : firstContent.startsWith('{') || firstContent.startsWith('[')
            ? 'json-like'
            : 'other'
  return { responseBodyBytes: new TextEncoder().encode(body).byteLength, responseBodyShape }
}

/**
 * 等待指定时间，同时允许取消等待。
 *
 * @param milliseconds 等待时间。
 * @param signal 取消信号。
 * @returns 在延时完成后兑现的 Promise。
 */
export function sleepWithSignal(milliseconds: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason)
      return
    }
    const timer = setTimeout(resolve, milliseconds)
    signal?.addEventListener(
      'abort',
      () => {
        clearTimeout(timer)
        reject(signal.reason)
      },
      { once: true },
    )
  })
}

/**
 * 合并调用方取消信号与单次请求超时信号。
 *
 * @param parent 调用方提供的取消信号。
 * @param timeoutMs 单次请求超时毫秒数。
 * @returns 合并信号、超时状态读取函数和资源清理函数。
 */
function requestSignal(
  parent: AbortSignal | undefined,
  timeoutMs: number,
): {
  signal: AbortSignal
  timedOut: () => boolean
  cleanup: () => void
} {
  const controller = new AbortController()
  let timeout = false
  const abortFromParent = () => controller.abort(parent?.reason)
  if (parent?.aborted) abortFromParent()
  else parent?.addEventListener('abort', abortFromParent, { once: true })
  // 使用独立控制器区分调用方取消和模块主动超时。
  const timer = setTimeout(() => {
    timeout = true
    controller.abort(new DOMException('Provider request timed out.', 'TimeoutError'))
  }, timeoutMs)
  return {
    signal: controller.signal,
    timedOut: () => timeout,
    cleanup: () => {
      clearTimeout(timer)
      parent?.removeEventListener('abort', abortFromParent)
    },
  }
}

// 按请求边界观察到的信号状态区分超时、取消与真实传输失败。
function classifyFetchFailure(
  cause: unknown,
  timedOut: boolean,
  parentAborted: boolean,
  runtime: ProviderRuntime,
): ReturnType<typeof providerFailureError> {
  if (timedOut) return providerFailureError({ kind: 'timeout', cause })
  if (parentAborted) return providerFailureError({ kind: 'aborted', cause })
  return providerFailureError({ kind: 'transport', runtime, cause })
}

/**
 * 请求 Provider JSON 接口，并统一处理超时、取消、重试、错误分类和脱敏诊断。
 *
 * @param url Provider 请求地址。
 * @param init 原生 fetch 请求配置。
 * @param options 可注入的网络与重试运行参数。
 * @returns 已解析的 JSON 值。
 * @throws {AgentRuntimeError} 请求失败、取消、超时或响应不是合法 JSON 时抛出。
 */
export async function requestProviderJson(
  url: string,
  init: RequestInit,
  options: ProviderHttpOptions,
): Promise<unknown> {
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS
  const maxRetries = options.maxRetries ?? DEFAULT_MAX_RETRIES
  const maxRetryDelayMs = options.maxRetryDelayMs ?? DEFAULT_MAX_RETRY_DELAY_MS
  const method = init.method?.toUpperCase() ?? 'GET'
  const safeUrl = redactProviderUrl(url)
  let attempt = 0

  while (true) {
    if (options.signal?.aborted) {
      throw providerFailureError({ kind: 'aborted', cause: options.signal.reason })
    }
    const scoped = requestSignal(options.signal, timeoutMs)
    const startedAt = options.now()
    const baseDiagnostic = {
      method,
      url: safeUrl,
      attempt: attempt + 1,
      stage: options.stage,
    }
    let malformedBody: string | undefined
    emitProviderDiagnostic(options.diagnostics, { phase: 'request', ...baseDiagnostic })
    try {
      let response: Response
      try {
        response = await options.fetch(url, { ...init, signal: scoped.signal })
      } catch (cause) {
        throw classifyFetchFailure(
          cause,
          scoped.timedOut(),
          options.signal?.aborted === true,
          options.runtime,
        )
      }
      const responseDiagnostic = {
        ...baseDiagnostic,
        status: response.status,
        contentType: response.headers.get('content-type') ?? undefined,
        durationMs: Math.max(0, options.now() - startedAt),
      }
      emitProviderDiagnostic(options.diagnostics, { phase: 'response', ...responseDiagnostic })

      if (!response.ok) {
        const retryAfterMs = parseRetryAfter(response.headers.get('retry-after'), options.now())
        if (attempt < maxRetries && shouldRetry(response.status)) {
          emitProviderDiagnostic(options.diagnostics, { phase: 'retry', ...responseDiagnostic })
          attempt += 1
          // 先释放本次请求的超时计时器，再等待重试窗口，避免计时器跨重试误触发。
          scoped.cleanup()
          try {
            await options.sleep(Math.min(retryAfterMs ?? 0, maxRetryDelayMs), options.signal)
          } catch (cause) {
            throw providerFailureError({ kind: 'aborted', cause })
          }
          continue
        }
        let body: string
        try {
          body = await response.text()
        } catch (cause) {
          throw classifyFetchFailure(
            cause,
            scoped.timedOut(),
            options.signal?.aborted === true,
            options.runtime,
          )
        }
        throw providerFailureError({
          kind: 'http',
          status: response.status,
          ...(retryAfterMs === undefined ? {} : { retryAfterMs }),
          details: parseProviderErrorDetails(body),
        })
      }

      let body: string
      try {
        body = await response.text()
      } catch (cause) {
        throw classifyFetchFailure(
          cause,
          scoped.timedOut(),
          options.signal?.aborted === true,
          options.runtime,
        )
      }
      try {
        return JSON.parse(body)
      } catch (cause) {
        malformedBody = body
        throw providerFailureError({
          kind: 'malformed',
          message: 'The Provider returned malformed JSON.',
          cause,
        })
      }
    } catch (error) {
      const runtimeError = toAgentRuntimeError(error)
      emitProviderDiagnostic(options.diagnostics, {
        phase: 'failure',
        ...baseDiagnostic,
        durationMs: Math.max(0, options.now() - startedAt),
        code: runtimeError.code,
        ...(malformedBody === undefined ? {} : malformedBodyDetails(malformedBody)),
      })
      throw runtimeError
    } finally {
      scoped.cleanup()
    }
  }
}
