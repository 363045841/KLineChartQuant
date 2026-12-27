// 测试用工具执行上下文与 park 断言，集中维护 RuntimeToolContext 的默认替身。
import type { ToolPark } from '@earendil-works/pi-durable'
import type { RuntimeToolContext, RuntimeToolResult } from '../pi/types.js'

/** 创建工具执行上下文；默认无已投递信号，可按用例覆盖信号、进度或调用定位。 */
export function createToolContext(overrides: Partial<RuntimeToolContext> = {}): RuntimeToolContext {
  return {
    sessionId: 'session',
    runId: 'run',
    toolCallId: 'call',
    signal: new AbortController().signal,
    progress: () => undefined,
    readSignal: async () => undefined,
    deliverSignal: async () => 'closed',
    ...overrides,
  }
}

/** 断言工具返回结果而不是 park；返回收窄后的工具结果供字段断言。 */
export function expectToolResult(result: RuntimeToolResult | ToolPark): RuntimeToolResult {
  if ('kind' in result) throw new Error('Expected a tool result instead of a park.')
  return result
}
