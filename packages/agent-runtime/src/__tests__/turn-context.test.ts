// 易变上下文注入：只改本次请求的消息副本，不污染历史。
import {
  contentText,
  createModels,
  fauxAssistantMessage,
  fauxProvider,
  type Message,
  type TranscriptContext,
  type UserMessage,
} from '@earendil-works/pi-ai'
import { describe, expect, it } from 'vitest'
import type { RuntimeSupport } from '../application/types.js'
import { injectTurnContext } from '../pi/impl/turn-context.js'
import type { AgentRunPlan } from '../pi/types.js'
import { createTestRuntime, entryItems, entryText, waitForSession } from './_runtime-fixture.js'

/** 构造一条用户消息。 */
function user(content: UserMessage['content']): UserMessage {
  return { role: 'user', content, timestamp: 1 }
}

/** 构造一条助手消息，用来确认只改写最后一条用户消息。 */
function assistant(text: string): Message {
  return {
    role: 'assistant',
    content: [{ type: 'text', text }],
    api: 'openai-completions',
    provider: 'test',
    model: 'test',
    usage: {
      input: 0,
      output: 0,
      cacheRead: 0,
      cacheWrite: 0,
      totalTokens: 0,
      cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
    },
    stopReason: 'stop',
    timestamp: 2,
  }
}

describe('injectTurnContext', () => {
  it.each<{
    name: string
    messages: Message[]
    turnContext: string | undefined
    expected?: UserMessage['content']
  }>([
    {
      name: '字符串正文注入最后一条用户消息，且不改写原消息列表',
      messages: [user('old'), assistant('reply'), user('current')],
      turnContext: 'Now: 2026-11-17',
      expected: 'Now: 2026-11-17\n\ncurrent',
    },
    {
      name: '块列表正文在前置文本块后保留原有内容',
      messages: [user([{ type: 'text', text: 'current' }])],
      turnContext: 'context',
      expected: [
        { type: 'text', text: 'context\n\n' },
        { type: 'text', text: 'current' },
      ],
    },
    { name: '没有上下文时不改写消息', messages: [user('current')], turnContext: undefined },
    { name: '没有用户消息时不改写消息', messages: [assistant('reply')], turnContext: 'context' },
  ])('$name', ({ messages, turnContext, expected }) => {
    const snapshot = JSON.stringify(messages)
    const injected = injectTurnContext(messages, turnContext)

    if (expected === undefined) expect(injected).toBeUndefined()
    else expect(injected?.at(-1)).toMatchObject({ role: 'user', content: expected })
    expect(JSON.stringify(messages)).toBe(snapshot)
  })

  it('通过 Pi beforeRequest hook 注入模型请求，但用户条目只保存原文', async () => {
    const requests: TranscriptContext[] = []
    const faux = fauxProvider({ tokensPerSecond: 10_000, tokenSize: { min: 1, max: 1 } })
    faux.setResponses([
      (context) => {
        requests.push(context)
        return fauxAssistantMessage('ok')
      },
    ])
    const models = createModels()
    models.setProvider(faux.provider)
    const support: RuntimeSupport = {
      createPlan: (input): AgentRunPlan => ({
        models,
        model: faux.getModel(),
        tools: [],
        mode: input.mode,
        systemPrompt: 'You are a test agent.',
        ...(input.context?.items.length
          ? { turnContext: `Chart context: ${JSON.stringify(input.context.items)}.` }
          : {}),
      }),
    }
    const runtime = await createTestRuntime({ support })
    try {
      const session = await runtime.app.createSession()
      await runtime.app.startRun({
        sessionId: session.id,
        content: [{ type: 'text', text: 'raw prompt' }],
        mode: 'plan',
        context: { items: [{ kind: 'chart-symbol', value: { symbol: 'BTCUSDT', name: null } }] },
      })
      const view = await waitForSession(runtime.app, session.id, (candidate) =>
        entryItems(candidate).some(
          (entry) => entry.kind === 'pi.assistant' && entryText(entry).length > 0,
        ),
      )
      const entry = entryItems(view)[0]
      expect(entry ? entryText(entry) : '').toBe('raw prompt')
      let message: Message | undefined
      for (const item of requests[0]?.messages ?? []) {
        if (item.role === 'user') message = item
      }
      const content = message ? contentText(message.content) : ''
      expect(content).toContain('Chart context:')
      expect(content).toContain('BTCUSDT')
      expect(content.endsWith('\n\nraw prompt')).toBe(true)
    } finally {
      await runtime.close()
    }
  })
})
