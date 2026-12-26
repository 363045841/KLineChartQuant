// 本文件集中把网络搜索上游失败映射为运行时错误码，保证所有提供商共享同一套错误语义。
import { AGENT_RUNTIME_ERROR_CODES } from '@363045841yyt/klinechart-core'
import { AgentRuntimeError } from '../../contracts/errors.js'

/** 上游失败上下文：提供商展示名与是否携带用户保存的 Key。 */
export interface WebSearchFailureContext {
  readonly providerName: string
  readonly hasApiKey: boolean
  readonly raw?: string
}

/**
 * 判定未知值是否为普通对象。
 *
 * @param value 待判定值
 * @returns 是否为非数组普通对象
 */
export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** 构造诊断字段；没有原文时不附加 raw。 */
function diagnostic(raw: string | undefined): { readonly raw?: string } {
  return raw === undefined || raw.length === 0 ? {} : { raw }
}

/**
 * 必需 Key 的提供商在缺少 Key 时显式失败。
 *
 * @param providerName 提供商展示名
 * @returns 未配置错误
 */
export function webSearchMissingApiKey(providerName: string): AgentRuntimeError {
  return new AgentRuntimeError(
    AGENT_RUNTIME_ERROR_CODES.PROVIDER_NOT_CONFIGURED,
    `The ${providerName} web search provider requires an API key.`,
    {
      retryable: false,
      recommendedAction: `Ask the user to save a ${providerName} API key in Agent settings.`,
    },
  )
}

/**
 * 上游响应不符合预期结构时报告格式错误，不伪造搜索结果。
 *
 * @param providerName 提供商展示名
 * @param detail 失败细节
 * @returns 格式错误
 */
export function webSearchMalformed(providerName: string, detail: string): AgentRuntimeError {
  return new AgentRuntimeError(
    AGENT_RUNTIME_ERROR_CODES.PROVIDER_MALFORMED_RESPONSE,
    `${providerName} returned a web search response the runtime could not read: ${detail}`,
    { retryable: false, recommendedAction: 'Retry with a different query.' },
  )
}

/**
 * 网络层失败统一报可重试的不可用；调用方取消由上层先行上抛。
 *
 * @param providerName 提供商展示名
 * @param cause 底层异常
 * @returns 提供商不可用错误
 */
export function webSearchUnreachable(
  providerName: string,
  cause: unknown,
): AgentRuntimeError {
  return new AgentRuntimeError(
    AGENT_RUNTIME_ERROR_CODES.PROVIDER_UNAVAILABLE,
    `Web search could not reach ${providerName}.`,
    { retryable: true, recommendedAction: 'Retry the search.', cause },
  )
}

/**
 * 单次请求超时映射为可重试的超时错误。
 *
 * @param providerName 提供商展示名
 * @returns 超时错误
 */
export function webSearchTimeout(providerName: string): AgentRuntimeError {
  return new AgentRuntimeError(
    AGENT_RUNTIME_ERROR_CODES.PROVIDER_TIMEOUT,
    `${providerName} web search timed out.`,
    { retryable: true, recommendedAction: 'Retry the search.' },
  )
}

/**
 * 响应体超过上限时显式拒绝，避免异常上游耗尽内存。
 *
 * @param providerName 提供商展示名
 * @returns 载荷过大错误
 */
export function webSearchPayloadTooLarge(providerName: string): AgentRuntimeError {
  return new AgentRuntimeError(
    AGENT_RUNTIME_ERROR_CODES.PAYLOAD_TOO_LARGE,
    `${providerName} returned a web search response that exceeded the size limit.`,
    { retryable: false, recommendedAction: 'Retry with a different query.' },
  )
}

/**
 * 上游拒绝或工具级失败且无法归类时报告提供商错误。
 *
 * @param providerName 提供商展示名
 * @param message 错误说明
 * @param raw 上游原文
 * @returns 提供商错误
 */
export function webSearchProviderError(
  providerName: string,
  message: string,
  raw?: string,
): AgentRuntimeError {
  return new AgentRuntimeError(AGENT_RUNTIME_ERROR_CODES.PROVIDER_ERROR, message, {
    retryable: false,
    recommendedAction: 'Retry with a different query.',
    ...diagnostic(raw),
  })
}

/**
 * 把 HTTP 状态映射成稳定错误码；额度类失败走可切换的配额错误。
 *
 * @param status HTTP 状态码
 * @param context 提供商失败上下文
 * @returns 对应运行时错误
 */
export function webSearchHttpFailure(
  status: number,
  context: WebSearchFailureContext,
): AgentRuntimeError {
  const { providerName, hasApiKey, raw } = context
  const extra = diagnostic(raw)
  if (status === 401) {
    return new AgentRuntimeError(
      AGENT_RUNTIME_ERROR_CODES.PROVIDER_AUTHENTICATION,
      `${providerName} web search authentication failed.`,
      {
        retryable: false,
        recommendedAction: hasApiKey
          ? `Tell the user the saved ${providerName} API key is invalid, and ask them to replace or clear it in Agent settings.`
          : `Tell the user ${providerName} web search needs a valid API key or connection.`,
        ...extra,
      },
    )
  }
  if (status === 403) {
    return new AgentRuntimeError(
      AGENT_RUNTIME_ERROR_CODES.PROVIDER_PERMISSION,
      `${providerName} refused the web search request.`,
      {
        retryable: false,
        recommendedAction: `Tell the user ${providerName} web search is not allowed for this connection.`,
        ...extra,
      },
    )
  }
  if (status === 429) {
    return new AgentRuntimeError(
      AGENT_RUNTIME_ERROR_CODES.PROVIDER_RATE_LIMITED,
      `${providerName} web search is rate limited.`,
      {
        retryable: false,
        recommendedAction: `Wait for ${providerName} to accept searches again, or switch to another web search provider in Agent settings.`,
        ...extra,
      },
    )
  }
  if (status === 402 || status === 432) {
    return new AgentRuntimeError(
      AGENT_RUNTIME_ERROR_CODES.PROVIDER_QUOTA_EXCEEDED,
      `${providerName} web search quota is exhausted.`,
      {
        retryable: false,
        recommendedAction: `Tell the user the ${providerName} web search quota or balance is exhausted, and that another provider can be selected in Agent settings.`,
        ...extra,
      },
    )
  }
  if (status === 408 || status === 504) {
    return new AgentRuntimeError(
      AGENT_RUNTIME_ERROR_CODES.PROVIDER_TIMEOUT,
      `${providerName} web search timed out.`,
      { retryable: true, recommendedAction: 'Retry the search.', ...extra },
    )
  }
  if (status >= 500) {
    return new AgentRuntimeError(
      AGENT_RUNTIME_ERROR_CODES.PROVIDER_UNAVAILABLE,
      `${providerName} web search is unavailable.`,
      { retryable: true, recommendedAction: 'Retry the search.', ...extra },
    )
  }
  return webSearchProviderError(
    providerName,
    `${providerName} rejected the web search request.`,
    raw,
  )
}

/**
 * 解析 MCP 工具级错误文本：状态码优先，其次识别限流与额度文案。
 *
 * @param text 工具错误正文
 * @param context 提供商失败上下文
 * @returns 对应运行时错误
 */
export function webSearchToolFailure(
  text: string,
  context: WebSearchFailureContext,
): AgentRuntimeError {
  const statusText =
    /\((\d{3})\)/.exec(text)?.[1] ??
    /\bHTTP\s+(\d{3})\b/i.exec(text)?.[1] ??
    /\bstatus\s*[:=]?\s*(\d{3})\b/i.exec(text)?.[1]
  if (statusText !== undefined) {
    return webSearchHttpFailure(Number(statusText), { ...context, raw: text })
  }
  if (/rate\s*limit|too many requests/i.test(text)) {
    return webSearchHttpFailure(429, { ...context, raw: text })
  }
  if (/quota|usage\s+limit|credits?\b|balance|used\s+up/i.test(text)) {
    return webSearchHttpFailure(402, { ...context, raw: text })
  }
  return webSearchProviderError(
    context.providerName,
    `${context.providerName} web search failed.`,
    text,
  )
}

/**
 * 解析 JSON-RPC 错误：限流与额度按文案分类，其余按可重试的上游失败处理。
 *
 * @param message JSON-RPC 错误文本
 * @param context 提供商失败上下文
 * @returns 对应运行时错误
 */
export function webSearchRpcFailure(
  message: string,
  context: WebSearchFailureContext,
): AgentRuntimeError {
  if (/rate\s*limit/i.test(message)) {
    return webSearchHttpFailure(429, { ...context, raw: message })
  }
  if (/quota|usage\s+limit|credits?\b|balance/i.test(message)) {
    return webSearchHttpFailure(402, { ...context, raw: message })
  }
  return new AgentRuntimeError(
    AGENT_RUNTIME_ERROR_CODES.PROVIDER_UNAVAILABLE,
    `${context.providerName} web search failed.`,
    {
      retryable: true,
      recommendedAction: 'Retry the search.',
      raw: message,
    },
  )
}
