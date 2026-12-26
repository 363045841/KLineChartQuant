/** 工具失败边界：除取消外所有异常都收敛成模型可见的失败信封。 */
import { describe, expect, it } from 'vitest'
import { AGENT_RUNTIME_ERROR_CODES, AgentRuntimeError } from '../contracts/errors.js'
import type { AgentErrorView } from '../contracts/ui.js'
import type { RuntimeToolDefinition, RuntimeToolResult } from '../pi/types.js'
import { toolFailureResult, toolFailureView, withToolFailureBoundary } from '../tools/failure.js'

/** 最小运行上下文：只提供边界需要的取消信号。 */
const context = (signal: AbortSignal = new AbortController().signal) => ({
  sessionId: 'session',
  runId: 'run',
  toolCallId: 'call',
  signal,
  progress: () => undefined,
})

/** 构造一只最小运行时工具。 */
function tool(execute: RuntimeToolDefinition['execute']): RuntimeToolDefinition {
  return {
    name: 'test.tool',
    label: 'test',
    description: 'test',
    parameters: { type: 'object' },
    effect: 'read',
    executionMode: 'parallel',
    execute,
  }
}

describe('tool failure boundary', () => {
  it('失败信封的正文、summary 与 failure 视图来自同一份数据', () => {
    const view: AgentErrorView = {
      code: 'INVALID_PARAM',
      message: 'Parameter bad',
      retryable: false,
      recommendedAction: 'Fix it.',
      details: { field: 'sigma' },
    }
    const result = toolFailureResult(view)

    expect(result.failure).toBe(view)
    expect(result.summary).toBe(view.message)
    expect(JSON.parse(result.content)).toEqual({
      success: false,
      failure: view,
      stateChanged: false,
    })
  })

  it.each([
    {
      name: '运行时错误保留 view',
      error: new AgentRuntimeError(AGENT_RUNTIME_ERROR_CODES.TOOL_NOT_ALLOWED, 'denied', {
        retryable: false,
        recommendedAction: 'Use an enabled tool.',
      }),
      expected: {
        code: AGENT_RUNTIME_ERROR_CODES.TOOL_NOT_ALLOWED,
        message: 'denied',
        retryable: false,
        recommendedAction: 'Use an enabled tool.',
      },
    },
    {
      name: '序列化错误视图保留推荐动作',
      error: {
        code: 'DRAWING_NOT_FOUND',
        message: 'missing',
        retryable: false,
        recommendedAction: 'Call drawings_list.',
      },
      expected: {
        code: 'DRAWING_NOT_FOUND',
        message: 'missing',
        retryable: false,
        recommendedAction: 'Call drawings_list.',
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
  ])('失败分类：$name', ({ error, expected }) => {
    expect(toolFailureView(error)).toEqual(expected)
  })

  it.each([
    {
      name: '成功结果原样返回',
      execute: async (): Promise<RuntimeToolResult> => ({ content: '{"ok":true}', summary: 'ok' }),
      assert: (result: RuntimeToolResult) => {
        expect(result).toEqual({ content: '{"ok":true}', summary: 'ok' })
      },
    },
    {
      name: 'AgentRuntimeError 转成失败结果',
      execute: async () => {
        throw new AgentRuntimeError(AGENT_RUNTIME_ERROR_CODES.TARGET_LOST, 'gone')
      },
      assert: (result: RuntimeToolResult) => {
        expect(result.failure?.code).toBe(AGENT_RUNTIME_ERROR_CODES.TARGET_LOST)
        expect(result.content).toContain('"success":false')
      },
    },
    {
      name: '未知异常转成内部错误',
      execute: async () => {
        throw new Error('boom')
      },
      assert: (result: RuntimeToolResult) => {
        expect(result.failure).toMatchObject({
          code: AGENT_RUNTIME_ERROR_CODES.INTERNAL_ERROR,
          message: 'boom',
          retryable: false,
        })
        expect(JSON.parse(result.content)).toMatchObject({ success: false, stateChanged: false })
      },
    },
  ])('工具边界：$name', async ({ execute, assert }) => {
    const result = await withToolFailureBoundary(tool(execute)).execute({}, context())
    assert(result)
  })

  it('取消继续外抛而不是伪装成工具失败', async () => {
    const controller = new AbortController()
    controller.abort()
    const bounded = withToolFailureBoundary(tool(async () => ({ content: '', summary: '' })))
    await expect(bounded.execute({}, context(controller.signal))).rejects.toThrow()

    const abortError = new Error('aborted')
    abortError.name = 'AbortError'
    const throwing = withToolFailureBoundary(
      tool(async () => {
        throw abortError
      }),
    )
    await expect(throwing.execute({}, context())).rejects.toThrow('aborted')
  })
})
