// 用户内容边界测试：文本与图片进入同一份模型消息，非法图片与模型能力不匹配都显式失败。
import { describe, expect, it } from 'vitest'
import { type AgentUserContent, KQ_USER_ENTRY_KIND } from '../contracts/ui.js'
import { createTestRuntime, entryItems } from './_runtime-fixture.js'

/** 1×1 透明 PNG，可被 Pi 图片处理器解码并原样保留。 */
const PNG =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='
const TEXT: AgentUserContent[number] = { type: 'text', text: 'inspect image' }
const IMAGE: AgentUserContent[number] = { type: 'image', data: PNG, mimeType: 'image/png' }

describe('Agent user content', () => {
  it('persists text and image parts as the single user message source', async () => {
    const runtime = await createTestRuntime({
      configured: true,
      inputModalities: ['text', 'image'],
    })
    try {
      const session = await runtime.app.createSession()
      await runtime.app.startRun({
        sessionId: session.id,
        content: [TEXT, IMAGE],
        mode: 'plan',
      })
      const view = await runtime.app.openSession(session.id)
      const entry = entryItems(view).find((item) => item.kind === KQ_USER_ENTRY_KIND)
      expect(entry?.data).toBeUndefined()
      const message = entry?.model?.[0]
      expect(message?.role).toBe('user')
      if (message?.role !== 'user') throw new Error('missing user message')
      expect(message.content).toEqual([TEXT, IMAGE])
    } finally {
      await runtime.close()
    }
  })

  it('reuses image content on regenerate without losing the image', async () => {
    const runtime = await createTestRuntime({
      configured: true,
      inputModalities: ['text', 'image'],
    })
    try {
      const session = await runtime.app.createSession()
      await runtime.app.startRun({
        sessionId: session.id,
        content: [TEXT, IMAGE],
        mode: 'plan',
      })
      const opened = await runtime.app.openSession(session.id)
      const userEntry = entryItems(opened).find((item) => item.kind === KQ_USER_ENTRY_KIND)
      if (!userEntry) throw new Error('missing user entry')
      const started = await runtime.app.retryRun({
        sessionId: session.id,
        entryId: userEntry.id,
        mode: 'plan',
      })
      const retried = await runtime.app.openSession(started.sessionId)
      const retriedUser = entryItems(retried).find((item) => item.kind === KQ_USER_ENTRY_KIND)
      const message = retriedUser?.model?.[0]
      if (message?.role !== 'user') throw new Error('missing regenerated user message')
      expect(message.content).toEqual([TEXT, IMAGE])
    } finally {
      await runtime.close()
    }
  })

  it.each<[string, AgentUserContent, string]>([
    ['empty content', [], 'INVALID_PAYLOAD'],
    ['blank text', [{ type: 'text', text: '   ' }], 'INVALID_PAYLOAD'],
    ['five images', [TEXT, IMAGE, IMAGE, IMAGE, IMAGE, IMAGE], 'PAYLOAD_TOO_LARGE'],
    [
      'invalid image bytes',
      [{ type: 'image', data: 'bm90IGFuIGltYWdl', mimeType: 'image/png' }],
      'INVALID_PAYLOAD',
    ],
  ])('rejects %s with %s', async (_name, content, code) => {
    const runtime = await createTestRuntime({
      configured: true,
      inputModalities: ['text', 'image'],
    })
    try {
      const session = await runtime.app.createSession()
      await expect(
        runtime.app.startRun({ sessionId: session.id, content, mode: 'plan' }),
      ).rejects.toMatchObject({ code })
      const view = await runtime.app.openSession(session.id)
      expect(entryItems(view)).toHaveLength(0)
    } finally {
      await runtime.close()
    }
  })

  it('rejects images when the selected model does not declare image input', async () => {
    const runtime = await createTestRuntime({ configured: true, inputModalities: ['text'] })
    try {
      const session = await runtime.app.createSession()
      await expect(
        runtime.app.startRun({ sessionId: session.id, content: [TEXT, IMAGE], mode: 'plan' }),
      ).rejects.toMatchObject({ code: 'INVALID_PAYLOAD' })
    } finally {
      await runtime.close()
    }
  })
})
