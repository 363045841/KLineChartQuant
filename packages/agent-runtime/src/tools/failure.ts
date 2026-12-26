/**
 * 工具失败边界：唯一把抛出异常投影成模型可读失败信封的位置。
 *
 * 所有运行时工具都经过 `withToolFailureBoundary`，除取消外不向运行层抛出异常；
 * 已知运行时/序列化错误保留 code 与 details，未知异常统一映射为 INTERNAL_ERROR。
 */
import { AGENT_RUNTIME_ERROR_CODES, isAgentErrorViewCode } from '@363045841yyt/klinechart-core'
import { AgentRuntimeError } from '../contracts/errors.js'
import type { AgentErrorView } from '../contracts/ui.js'
import type { RuntimeToolDefinition, RuntimeToolResult } from '../pi/types.js'

/** 内部错误的统一模型提示：失败不可自修正，避免模型原样重试。 */
const INTERNAL_ERROR_ACTION = 'Do not retry the same call; report the failure to the user.'

/** 普通对象判定；数组与 null 不是错误视图。 */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** 取消是运行控制流，不是可展示的工具失败。 */
function isAbortError(error: unknown): boolean {
  return error instanceof Error && (error.name === 'AbortError' || error.name === 'TimeOutError')
}

/** 读取可选的字符串字段，非字符串视为未提供。 */
function optionalString(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined
}

/**
 * 把任意错误投影为 AgentErrorView。
 *
 * 运行时错误与已序列化的错误视图保留原字段；其余异常收敛为不可重试的内部错误。
 *
 * @param error 捕获到的任意异常
 * @returns 可序列化并进入模型上下文的错误视图
 */
export function toolFailureView(error: unknown): AgentErrorView {
  if (error instanceof AgentRuntimeError) return error.toView()
  if (isRecord(error) && typeof error.code === 'string' && typeof error.message === 'string') {
    const code = isAgentErrorViewCode(error.code)
      ? error.code
      : AGENT_RUNTIME_ERROR_CODES.INTERNAL_ERROR
    const providerCode = optionalString(error.providerCode)
    const raw = optionalString(error.raw)
    const recommendedAction = optionalString(error.recommendedAction)
    return {
      code,
      message: error.message,
      retryable: error.retryable === true,
      ...(providerCode === undefined ? {} : { providerCode }),
      ...(raw === undefined ? {} : { raw }),
      ...(recommendedAction === undefined ? {} : { recommendedAction }),
    }
  }
  const message =
    error instanceof Error && error.message.length > 0
      ? error.message
      : 'The tool failed unexpectedly.'
  return {
    code: AGENT_RUNTIME_ERROR_CODES.INTERNAL_ERROR,
    message,
    retryable: false,
    recommendedAction: INTERNAL_ERROR_ACTION,
  }
}

/**
 * 把工具失败投影成标准结果。
 *
 * 正文、摘要与 UI 字段必须来自同一份错误视图，否则模型读到的错误与用户看到会漂移。
 *
 * @param failure 业务工具产生的可修正错误
 * @returns 带 `success: false` 信封的运行时工具结果
 */
export function toolFailureResult(failure: AgentErrorView): RuntimeToolResult {
  return {
    content: JSON.stringify({ success: false, failure, stateChanged: false }),
    summary: failure.message,
    failure,
  }
}

/**
 * 给运行时工具套上统一失败边界。
 *
 * 取消直接外抛；其他异常统一转成失败结果，保证模型总能看到失败原因而不是运行中断。
 *
 * @param definition 原始运行时工具定义
 * @returns 除取消外不抛错的运行时工具定义
 */
export function withToolFailureBoundary(definition: RuntimeToolDefinition): RuntimeToolDefinition {
  return {
    ...definition,
    async execute(input, context) {
      context.signal.throwIfAborted()
      try {
        return await definition.execute(input, context)
      } catch (error) {
        if (context.signal.aborted || isAbortError(error)) throw error
        return toolFailureResult(toolFailureView(error))
      }
    },
  }
}
