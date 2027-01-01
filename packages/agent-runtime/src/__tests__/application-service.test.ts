// 应用服务测试：目录与视图事件、窗口分页与更早条目的按需加载。
import { BACKGROUND_CONTEXT } from '@earendil-works/chord/context'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { RuntimeLogSink } from '../application/types.js'
import type { TitleGenerator } from '../titles/types.js'
import { createTestRuntime, entryItems, type TestRuntime } from './_runtime-fixture.js'

/** 创建带标题生成器与可选日志的独立运行时，测试结束后自动关闭。 */
async function withTitleRuntime(
  options: { titleGenerator: TitleGenerator; logger?: RuntimeLogSink },
  run: (titleRuntime: TestRuntime) => Promise<void>,
): Promise<void> {
  const titleRuntime = await createTestRuntime({ configured: true, ...options })
  try {
    await run(titleRuntime)
  } finally {
    await titleRuntime.close()
  }
}

let runtime: TestRuntime

beforeEach(async () => {
  runtime = await createTestRuntime()
})

afterEach(async () => {
  await runtime.close()
})

describe('AgentApplicationService', () => {
  it('publishes catalog and close events for session lifecycle changes', async () => {
    const events: string[] = []
    const unsubscribe = runtime.app.subscribe((event) => events.push(event.type))

    const session = await runtime.app.createSession()
    await runtime.app.openSession(session.id)
    await runtime.app.deleteSession(session.id)
    unsubscribe()

    expect(events).toContain('sessions.changed')
    expect(events).toContain('session.closed')
    expect(await runtime.app.listSessions()).toEqual([])
  })

  it('replaces the derived auto title with a generated title after the first reply', async () => {
    const inputs: Array<{ prompt: string; answer: string }> = []
    await withTitleRuntime(
      {
        titleGenerator: {
          async generate(input) {
            inputs.push({ prompt: input.prompt, answer: input.answer })
            return 'Bitcoin trend analysis'
          },
        },
      },
      async (titleRuntime) => {
        const session = await titleRuntime.app.createSession()
        const titleChanged = new Promise<string>((resolve) => {
          const unsubscribe = titleRuntime.app.subscribe((event) => {
            if (event.type !== 'sessions.changed') return
            const current = event.sessions.find((item) => item.id === session.id)
            if (current?.title !== 'Bitcoin trend analysis') return
            unsubscribe()
            resolve(current.title)
          })
        })
        await titleRuntime.app.startRun({
          sessionId: session.id,
          content: [{ type: 'text', text: 'summarize the current trend' }],
          mode: 'plan',
        })
        await expect(titleChanged).resolves.toBe('Bitcoin trend analysis')
        expect(inputs).toEqual([
          {
            prompt: 'summarize the current trend',
            answer: expect.stringContaining('visible chart context'),
          },
        ])
        expect((await titleRuntime.app.listSessions())[0]?.title).toBe('Bitcoin trend analysis')
      },
    )
  })

  it('keeps the derived auto title and logs a warning when title generation fails', async () => {
    const records: Array<{ event: string; level: string; message: unknown }> = []
    let notifyLogged: (() => void) | undefined
    const logged = new Promise<void>((resolve) => {
      notifyLogged = resolve
    })
    await withTitleRuntime(
      {
        titleGenerator: {
          async generate() {
            throw new Error('title model failed')
          },
        },
        logger: {
          write(record) {
            records.push({
              event: record.event,
              level: record.level,
              message: record.fields?.message,
            })
            notifyLogged?.()
          },
        },
      },
      async (titleRuntime) => {
        const session = await titleRuntime.app.createSession()
        await titleRuntime.app.startRun({
          sessionId: session.id,
          content: [{ type: 'text', text: 'summarize the current trend' }],
          mode: 'plan',
        })
        await logged
        expect(records).toEqual([
          { event: 'session.title.failed', level: 'warn', message: 'title model failed' },
        ])
        expect((await titleRuntime.app.listSessions())[0]?.title).toBe(
          'summarize the current trend',
        )
      },
    )
  })

  it('keeps the newest window and loads earlier entries on request', async () => {
    const session = await runtime.sessions.create()
    const handle = await runtime.sessions.watch(session.id, () => undefined)
    for (let index = 0; index < 60; index += 1) {
      await runtime.execution.harness.commit(
        (tx) =>
          tx.appendEntry(handle.conversation.id, {
            kind: 'pi.user',
            model: [{ role: 'user', content: `message ${index}`, timestamp: index }],
          }),
        BACKGROUND_CONTEXT,
      )
    }
    await handle.stop()

    const opened = await runtime.app.openSession(session.id)
    expect(entryItems(opened).length).toBeLessThan(60)
    expect(opened.items[0]?.kind).toBe('earlier')

    const loaded = await runtime.app.loadEarlier(session.id)
    expect(entryItems(loaded).length).toBe(60)
    expect(loaded.items.some((item) => item.kind === 'earlier')).toBe(false)
  })
})
