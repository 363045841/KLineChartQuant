// ask_user 工具契约测试：参数映射、Pi 原生 park/signal 唤醒、取消清理与真实 Harness 集成。
import { AGENT_RUNTIME_ERROR_CODES } from '@363045841yyt/klinechart-core'
import {
  contentText,
  createModels,
  fauxAssistantMessage,
  fauxProvider,
  fauxToolCall,
} from '@earendil-works/pi-ai'
import { describe, expect, it, vi } from 'vitest'
import { AgentRuntimeError } from '../contracts/errors.js'
import type { AgentRunPlan } from '../pi/types.js'
import { createToolContext } from '../testing/tool-context.js'
import {
  ASK_USER_TOOL_NAME,
  type AskUserExecutionContext,
  type AskUserHost,
  type AskUserOutcome,
  createAskUserTool,
} from '../tools/ask-user-tool.js'
import { createTestRuntime, entryItems, entryText, waitForSession } from './_runtime-fixture.js'

/** 一次最小提问请求。 */
const REQUEST = {
  question: 'Which instrument?',
  options: [
    { value: 'a', label: '南玻A' },
    { value: 'b', label: '国债指数' },
  ],
  multiSelect: false,
}

/** 构造可控答复的宿主替身；resolveAnswer 由用例在需要时调用。 */
function createHost() {
  let resolveAnswer: ((outcome: AskUserOutcome) => void) | undefined
  const requests: Array<{
    request: Parameters<AskUserHost['request']>[0]
    context: AskUserExecutionContext
  }> = []
  const dismissals: string[] = []
  const host: AskUserHost = {
    request: (request, context) => {
      requests.push({ request, context })
      return new Promise<AskUserOutcome>((resolve) => {
        resolveAnswer = resolve
      })
    },
    dismiss: (questionId) => {
      dismissals.push(questionId)
    },
  }
  return {
    host,
    requests,
    dismissals,
    resolve: (outcome: AskUserOutcome) => {
      if (!resolveAnswer) throw new Error('No pending ask_user request.')
      resolveAnswer(outcome)
    },
  }
}

/** 创建带 ask_user 工具的真实 Pi Harness 测试运行时。 */
async function createAskUserRuntime(host: AskUserHost) {
  const tool = createAskUserTool(host)
  const faux = fauxProvider({ tokensPerSecond: 10_000, tokenSize: { min: 1, max: 1 } })
  faux.setResponses([
    fauxAssistantMessage(
      fauxToolCall(
        ASK_USER_TOOL_NAME,
        { question: REQUEST.question, options: REQUEST.options },
        { id: 'call-1' },
      ),
      { stopReason: 'toolUse' },
    ),
    fauxAssistantMessage('Question answered.'),
  ])
  const models = createModels()
  models.setProvider(faux.provider)
  const plan: AgentRunPlan = {
    models,
    model: faux.getModel(),
    tools: [tool],
    mode: 'build',
    systemPrompt: 'You are a test agent.',
  }
  const runtime = await createTestRuntime({ support: { createPlan: () => plan } })
  try {
    const session = await runtime.app.createSession()
    return { app: runtime.app, session, close: () => runtime.close() }
  } catch (error) {
    await runtime.close()
    throw error
  }
}

describe('createAskUserTool', () => {
  it('声明为只读、串行、提问卡片工具', () => {
    const tool = createAskUserTool(createHost().host)
    expect(tool.name).toBe(ASK_USER_TOOL_NAME)
    expect(tool.effect).toBe('read')
    expect(tool.executionMode).toBe('sequential')
    expect(tool.presentation).toBe('question')
  })

  it('挂起前把提问送到宿主，并用稳定 questionId 作为信号 key', async () => {
    const fake = createHost()
    const tool = createAskUserTool(fake.host)
    const delivered: Array<{ signal: string; key: string; value: unknown }> = []
    const context = createToolContext({
      sessionId: 's-1',
      runId: 'r-1',
      toolCallId: 'call-1',
      readSignal: async () => undefined,
      deliverSignal: async (token, key, value) => {
        delivered.push({ signal: token.name, key, value })
        return 'delivered'
      },
    })

    const parked = await tool.execute(REQUEST, context)

    if (!('kind' in parked)) throw new Error('Expected ask_user to park.')
    if (parked.kind !== 'sleep') throw new Error('Expected ask_user to sleep on a signal.')
    expect(parked.signals?.[0]).toMatchObject({ signal: 'kq.ask_user.answer', key: 'r-1:call-1' })
    expect(fake.requests).toEqual([
      {
        request: { prompt: 'Which instrument?', options: REQUEST.options, multiSelect: false },
        context: { sessionId: 's-1', toolCallId: 'call-1', questionId: 'r-1:call-1' },
      },
    ])

    fake.resolve({ status: 'answered', answer: { selectedValues: ['b'], note: '备注' } })
    await vi.waitFor(() => expect(delivered).toHaveLength(1))
    expect(delivered[0]).toEqual({
      signal: 'kq.ask_user.answer',
      key: 'r-1:call-1',
      value: { status: 'answered', selectedValues: ['b'], note: '备注' },
    })
  })

  it.each<[string, AskUserHost['request'], Record<string, unknown>]>([
    ['用户取消', () => Promise.resolve({ status: 'cancelled' }), { status: 'cancelled' }],
    [
      '宿主失败',
      () => Promise.reject(new AgentRuntimeError(AGENT_RUNTIME_ERROR_CODES.TARGET_LOST, 'gone')),
      { status: 'failed', failure: { code: AGENT_RUNTIME_ERROR_CODES.TARGET_LOST } },
    ],
  ])('信号投递：%s', async (_label, request, expected) => {
    const tool = createAskUserTool({ request, dismiss: () => undefined })
    const delivered: unknown[] = []
    const parked = await tool.execute(
      REQUEST,
      createToolContext({
        readSignal: async () => undefined,
        deliverSignal: async (_token, _key, value) => {
          delivered.push(value)
          return 'delivered'
        },
      }),
    )
    if (!('kind' in parked)) throw new Error('Expected ask_user to park.')
    expect(parked.kind).toBe('sleep')
    await vi.waitFor(() => expect(delivered).toHaveLength(1))
    expect(delivered[0]).toMatchObject(expected)
  })

  it('取消挂起调用时撤销页面上的提问', async () => {
    const fake = createHost()
    const tool = createAskUserTool(fake.host)

    await tool.execute(REQUEST, createToolContext({ runId: 'r-2', toolCallId: 'call-2' }))
    await tool.cancel?.(REQUEST, { sessionId: 's-1', runId: 'r-2', toolCallId: 'call-2' })

    expect(fake.dismissals).toEqual(['r-2:call-2'])
  })

  it('在真实 Pi Harness 中 park 等待答复并唤醒继续运行', async () => {
    const fake = createHost()
    const runtime = await createAskUserRuntime(fake.host)
    try {
      await runtime.app.startRun({
        sessionId: runtime.session.id,
        content: [{ type: 'text', text: 'ask the user' }],
        mode: 'build',
      })
      await vi.waitFor(() => expect(fake.requests).toHaveLength(1))
      fake.resolve({ status: 'answered', answer: { selectedValues: ['a'], note: 'chosen' } })

      const view = await waitForSession(runtime.app, runtime.session.id, (candidate) =>
        entryItems(candidate).some(
          (entry) => entry.kind === 'pi.assistant' && entryText(entry).length > 0,
        ),
      )
      const toolResult = entryItems(view).find((entry) => entry.kind === 'pi.tool-result')
      const message = toolResult?.model?.[0]
      if (message?.role !== 'toolResult') throw new Error('Expected a tool result entry.')
      expect(JSON.parse(contentText(message.content))).toEqual({
        status: 'answered',
        selected: ['a'],
        note: 'chosen',
      })
    } finally {
      await runtime.close()
    }
  })

  it('取消运行会通过 Pi tool cancel 撤销挂起的提问', async () => {
    const fake = createHost()
    const runtime = await createAskUserRuntime(fake.host)
    try {
      await runtime.app.startRun({
        sessionId: runtime.session.id,
        content: [{ type: 'text', text: 'ask the user' }],
        mode: 'build',
      })
      await vi.waitFor(() => expect(fake.requests).toHaveLength(1))
      await runtime.app.cancelRun(runtime.session.id)
      await vi.waitFor(() => expect(fake.dismissals).toHaveLength(1))
      expect(fake.dismissals[0]).toMatch(/:call-1$/)
    } finally {
      await runtime.close()
    }
  })
})
