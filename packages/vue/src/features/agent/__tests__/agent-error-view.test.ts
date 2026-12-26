/** 错误视图投影：领域、输入、运行时与未知错误统一成 AgentErrorView。 */

import { AGENT_RUNTIME_ERROR_CODES } from '@363045841yyt/klinechart-agent-runtime'
import { ERROR_CODES, GENERIC_ERROR_CODES, KLineChartError } from '@363045841yyt/klinechart-core'
import { ToolInputValidationError } from '@363045841yyt/klinechart-core/agent-tools'
import { describe, expect, it } from 'vitest'
import { toAgentErrorView } from '../agent-error-view.js'

describe('toAgentErrorView', () => {
  it('工具输入错误保留可修正标记', () => {
    const error = new ToolInputValidationError('action=create requires row')
    expect(toAgentErrorView(error)).toEqual({
      code: GENERIC_ERROR_CODES.INVALID_ARGUMENTS,
      message: 'action=create requires row',
      retryable: true,
      recommendedAction: 'Correct the invalid field and retry the request.',
    })
  })

  it.each([
    {
      name: '领域参数错误保留 details 与恢复提示',
      error: new KLineChartError(
        GENERIC_ERROR_CODES.INVALID_PARAM,
        "Parameter 'sigma' must be positive",
        {
          details: { kind: 'regression-channel', field: 'sigma', expected: 'greater than 0' },
        },
      ),
      expected: {
        code: GENERIC_ERROR_CODES.INVALID_PARAM,
        message: "Parameter 'sigma' must be positive",
        retryable: false,
        details: { kind: 'regression-channel', field: 'sigma', expected: 'greater than 0' },
      },
    },
    {
      name: '可取数失败可重试',
      error: new KLineChartError(ERROR_CODES.FETCH_FAILED, 'upstream failed'),
      expected: {
        code: ERROR_CODES.FETCH_FAILED,
        message: 'upstream failed',
        retryable: true,
      },
    },
    {
      name: '已序列化的运行时错误保留字段',
      error: {
        code: AGENT_RUNTIME_ERROR_CODES.TARGET_LOST,
        message: 'chart gone',
        retryable: false,
        recommendedAction: 'Reconnect the chart.',
      },
      expected: {
        code: AGENT_RUNTIME_ERROR_CODES.TARGET_LOST,
        message: 'chart gone',
        retryable: false,
        recommendedAction: 'Reconnect the chart.',
      },
    },
    {
      name: '普通 Error 收敛为内部错误',
      error: new Error('boom'),
      expected: {
        code: AGENT_RUNTIME_ERROR_CODES.INTERNAL_ERROR,
        message: 'boom',
        retryable: false,
        recommendedAction: 'Do not retry the same call; report the failure to the user.',
      },
    },
    {
      name: '非 Error 值也收敛为内部错误',
      error: 'unexpected',
      expected: {
        code: AGENT_RUNTIME_ERROR_CODES.INTERNAL_ERROR,
        message: 'The tool failed unexpectedly.',
        retryable: false,
        recommendedAction: 'Do not retry the same call; report the failure to the user.',
      },
    },
  ])('$name', ({ error, expected }) => {
    expect(toAgentErrorView(error)).toMatchObject(expected)
  })
})
