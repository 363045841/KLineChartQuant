/** Agent 运行时错误：错误码与 core 共享同一份注册表，不在 runtime 复制码表。 */
import {
  AGENT_RUNTIME_ERROR_CODES,
  type AgentRuntimeErrorCode,
  isAgentRuntimeErrorCode,
} from '@363045841yyt/klinechart-core'
import type { AgentErrorView } from './ui.js'

export { AGENT_RUNTIME_ERROR_CODES, type AgentRuntimeErrorCode, isAgentRuntimeErrorCode }

export class AgentRuntimeError extends Error {
  readonly code: AgentRuntimeErrorCode
  readonly providerCode?: string
  readonly raw?: string
  readonly retryable: boolean
  readonly recommendedAction?: string

  constructor(
    code: AgentRuntimeErrorCode,
    message: string,
    options: {
      retryable?: boolean
      recommendedAction?: string
      providerCode?: string
      raw?: string
      cause?: unknown
    } = {},
  ) {
    super(message, options.cause === undefined ? undefined : { cause: options.cause })
    this.name = 'AgentRuntimeError'
    this.code = code
    this.providerCode = options.providerCode
    this.raw = options.raw
    this.retryable = options.retryable ?? false
    this.recommendedAction = options.recommendedAction
  }

  toView(): AgentErrorView {
    return {
      code: this.code,
      message: this.message,
      retryable: this.retryable,
      ...(this.providerCode === undefined ? {} : { providerCode: this.providerCode }),
      ...(this.raw === undefined ? {} : { raw: this.raw }),
      ...(this.recommendedAction === undefined
        ? {}
        : { recommendedAction: this.recommendedAction }),
    }
  }
}

export function toAgentRuntimeError(error: unknown): AgentRuntimeError {
  if (error instanceof AgentRuntimeError) return error
  return new AgentRuntimeError(
    AGENT_RUNTIME_ERROR_CODES.INTERNAL_ERROR,
    'The Agent runtime could not complete the request.',
    {
      retryable: true,
      recommendedAction: 'Retry the operation.',
      cause: error,
    },
  )
}

/**
 * 把宿主与页面之间序列化的错误视图还原成运行时错误。
 *
 * 非运行时协议码（例如工具领域错误）不能伪装成运行时错误码，统一回落为内部错误。
 *
 * @param view 可序列化的错误视图
 * @returns 带 code / retryable / recommendedAction 的错误实例
 */
export function agentRuntimeErrorFromView(view: AgentErrorView): AgentRuntimeError {
  return new AgentRuntimeError(
    isAgentRuntimeErrorCode(view.code) ? view.code : AGENT_RUNTIME_ERROR_CODES.INTERNAL_ERROR,
    view.message,
    {
      retryable: view.retryable,
      ...(view.providerCode === undefined ? {} : { providerCode: view.providerCode }),
      ...(view.raw === undefined ? {} : { raw: view.raw }),
      ...(view.recommendedAction === undefined
        ? {}
        : { recommendedAction: view.recommendedAction }),
    },
  )
}
