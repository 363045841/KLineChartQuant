// Provider 失败的结构化原因与唯一运行时错误投影。

import { AgentRuntimeError } from '../contracts/errors.js'
import type { ProviderRuntime } from './types.js'

/** Provider 失败响应中可安全展示的原始错误字段。 */
export interface ProviderErrorDetails {
  message?: string
  code?: string
  raw?: string
}

/** 一次 Provider 请求失败的结构化原因，所有传输路径都在这里收敛。 */
export type ProviderFailure =
  | {
      kind: 'http'
      status: number
      retryAfterMs?: number
      details?: ProviderErrorDetails
    }
  | { kind: 'timeout'; cause?: unknown }
  | { kind: 'aborted'; cause?: unknown }
  | { kind: 'transport'; runtime: ProviderRuntime; cause: unknown }
  | { kind: 'malformed'; message: string; cause?: unknown }

// 统一构造带稳定语义的运行时错误，可选字段只在有值时写入。
function runtimeError(
  code: AgentRuntimeError['code'],
  message: string,
  retryable: boolean,
  recommendedAction: string | undefined,
  extra: {
    providerCode?: string
    raw?: string
    cause?: unknown
  } = {},
): AgentRuntimeError {
  return new AgentRuntimeError(code, message, {
    retryable,
    ...(recommendedAction === undefined ? {} : { recommendedAction }),
    ...(extra.providerCode === undefined ? {} : { providerCode: extra.providerCode }),
    ...(extra.raw === undefined ? {} : { raw: extra.raw }),
    ...(extra.cause === undefined ? {} : { cause: extra.cause }),
  })
}

// 将 HTTP 状态码与可展示的 Provider 错误字段投影为稳定运行时错误。
function httpFailure(
  status: number,
  retryAfterMs: number | undefined,
  details: ProviderErrorDetails | undefined,
): AgentRuntimeError {
  const providerCode = details?.code ?? String(status)
  const extra = {
    providerCode,
    ...(details?.raw === undefined ? {} : { raw: details.raw }),
  }
  switch (status) {
    case 401:
      return runtimeError(
        'PROVIDER_AUTHENTICATION',
        details?.message ?? 'The Provider rejected the API credential.',
        false,
        'Check the API key and test the connection again.',
        extra,
      )
    case 403:
      return runtimeError(
        'PROVIDER_PERMISSION',
        details?.message ?? 'The Provider denied access to this resource.',
        false,
        'Check the credential permissions or account access.',
        extra,
      )
    case 404:
      return runtimeError(
        'PROVIDER_MODEL_NOT_FOUND',
        details?.message ?? 'The selected Provider model is unavailable.',
        false,
        'Refresh the model list and select another model.',
        extra,
      )
    case 429: {
      const wait =
        retryAfterMs === undefined ? '' : ` Retry after ${Math.ceil(retryAfterMs / 1_000)} seconds.`
      return runtimeError(
        'PROVIDER_RATE_LIMITED',
        details?.message ?? `The Provider rate-limited the request.${wait}`,
        true,
        'Wait for the retry window or select another model.',
        extra,
      )
    }
    default:
      if (status >= 500) {
        return runtimeError(
          'PROVIDER_UNAVAILABLE',
          details?.message ?? 'The Provider is temporarily unavailable.',
          true,
          'Retry later or select another model.',
          extra,
        )
      }
      return runtimeError(
        'PROVIDER_ERROR',
        details?.message ?? 'The Provider request was rejected.',
        false,
        'Review the Provider configuration and retry.',
        extra,
      )
  }
}

/**
 * 把结构化失败原因投影为唯一对外的 Agent 运行时错误。
 *
 * @param failure 请求边界捕获到的失败原因。
 * @returns 带稳定错误码、可重试语义与建议动作的运行时错误。
 */
export function providerFailureError(failure: ProviderFailure): AgentRuntimeError {
  switch (failure.kind) {
    case 'http':
      return httpFailure(failure.status, failure.retryAfterMs, failure.details)
    case 'timeout':
      return runtimeError(
        'PROVIDER_TIMEOUT',
        'The Provider request timed out.',
        true,
        'Retry the request or use a faster model.',
        { cause: failure.cause },
      )
    case 'aborted':
      return runtimeError('ABORTED', 'The Provider request was cancelled.', false, undefined, {
        cause: failure.cause,
      })
    case 'transport':
      if (failure.runtime === 'browser') {
        return runtimeError(
          'PROVIDER_UNAVAILABLE',
          'The browser could not complete the Provider request.',
          true,
          'The network may be unreachable, or the Provider may not allow this page origin (CORS). Enable CORS on the Provider or use the desktop app.',
          { cause: failure.cause },
        )
      }
      return runtimeError(
        'PROVIDER_UNAVAILABLE',
        'The app could not reach the Provider.',
        true,
        'Check the network connection, proxy, and Provider Base URL.',
        { cause: failure.cause },
      )
    case 'malformed':
      return runtimeError(
        'PROVIDER_MALFORMED_RESPONSE',
        failure.message,
        true,
        'Retry the request or select another model.',
        { cause: failure.cause },
      )
  }
}

/** 判断未知值是否为普通对象。 */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/**
 * 从 OpenAI-compatible 错误响应中读取原始 message、code 和 metadata.raw。
 *
 * @param body 上游错误响应正文。
 * @returns 可安全展示的错误字段；结构不匹配时返回 undefined。
 */
export function parseProviderErrorDetails(body: string): ProviderErrorDetails | undefined {
  try {
    const value: unknown = JSON.parse(body)
    if (!isRecord(value)) return undefined
    const error = value.error
    if (!isRecord(error)) return undefined
    const message = typeof error.message === 'string' ? error.message : undefined
    const code =
      typeof error.code === 'string' || typeof error.code === 'number'
        ? String(error.code)
        : undefined
    let raw: string | undefined
    const metadata = error.metadata
    if (isRecord(metadata) && typeof metadata.raw === 'string') raw = metadata.raw
    return message === undefined && code === undefined && raw === undefined
      ? undefined
      : { message, code, raw }
  } catch {
    return undefined
  }
}
