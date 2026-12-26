// 将桥接层与领域层抛出的 unknown 错误统一投影为 AgentErrorView。

import { toolFailureView } from '@363045841yyt/klinechart-agent-runtime'
import { ERROR_CODES, getRecoveryHint, isKLineChartError } from '@363045841yyt/klinechart-core'
import { ToolInputValidationError } from '@363045841yyt/klinechart-core/agent-tools'
import type { AgentErrorView } from './agent-contracts.js'

/** 可自动重试的领域错误码；与工具失败信封共用同一份范围。 */
const RETRYABLE_CODES: ReadonlySet<string> = new Set([
  ERROR_CODES.FETCH_FAILED,
  ERROR_CODES.FETCH_ABORTED,
])

/**
 * 把任意错误统一投影为 AgentErrorView。
 *
 * 领域错误保留错误码、details 与恢复提示；工具输入错误标记为可修正重试；
 * 运行时错误与未知异常交给运行时失败边界分类，保证模型与 UI 看到同一份错误。
 *
 * @param error 捕获到的未知错误
 * @returns 带 code、message、retryable、recommendedAction 与可选 details 的展示契约
 */
export function toAgentErrorView(error: unknown): AgentErrorView {
  if (error instanceof ToolInputValidationError) {
    return {
      code: error.code,
      message: error.message,
      retryable: true,
      recommendedAction: 'Correct the invalid field and retry the request.',
    }
  }
  if (isKLineChartError(error)) {
    return {
      code: error.code,
      message: error.message,
      retryable: RETRYABLE_CODES.has(error.code),
      recommendedAction: getRecoveryHint(error.code),
      ...(error.details === undefined ? {} : { details: error.details }),
    }
  }
  return toolFailureView(error)
}
