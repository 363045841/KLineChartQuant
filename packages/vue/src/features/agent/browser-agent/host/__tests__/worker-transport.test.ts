/** Agent Worker 传输：验证 SharedWorker 优先与 DedicatedWorker 回退的消息通道选择。 */
import { describe, expect, it, vi, afterEach } from 'vitest'
import { AGENT_HOST_PROTOCOL_VERSION } from '@363045841yyt/klinechart-agent-runtime/browser'
import { connectAgentWorkerTransport } from '../impl/worker-transport.js'

/** 构造最小的客户端断开消息，避免测试依赖完整宿主请求结构。 */
function detachMessage() {
  return { kind: 'detach' as const, protocolVersion: AGENT_HOST_PROTOCOL_VERSION }
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('connectAgentWorkerTransport', () => {
  it('prefers SharedWorker when the environment supports it', () => {
    let created: FakeSharedWorker | undefined
    class FakeSharedWorker {
      readonly port = {
        onmessage: null as ((event: MessageEvent) => void) | null,
        postMessage: vi.fn(),
        start: vi.fn(),
      }

      constructor(url: URL) {
        created = this
        expect(url).toBeInstanceOf(URL)
      }

      addEventListener(): void {}
    }
    vi.stubGlobal('SharedWorker', FakeSharedWorker)

    const transport = connectAgentWorkerTransport()
    transport.post(detachMessage())

    expect(created?.port.postMessage).toHaveBeenCalledWith(detachMessage())
    expect(created?.port.start).toHaveBeenCalledOnce()
  })

  it('falls back to DedicatedWorker and keeps the same protocol', () => {
    let created: FakeWorker | undefined
    class FakeWorker {
      onmessage: ((event: MessageEvent) => void) | null = null
      readonly postMessage = vi.fn()

      constructor(url: URL) {
        created = this
        expect(url).toBeInstanceOf(URL)
      }

      addEventListener(): void {}
    }
    vi.stubGlobal('SharedWorker', undefined)
    vi.stubGlobal('Worker', FakeWorker)

    const errors: Array<{ message: string }> = []
    const transport = connectAgentWorkerTransport()
    transport.onError((error) => errors.push({ message: error.message }))
    transport.post(detachMessage())

    expect(created?.postMessage).toHaveBeenCalledWith(detachMessage())

    // 非法消息与 SharedWorker 路径一样转为显式错误，而不是静默丢失。
    created?.onmessage?.(new MessageEvent('message', { data: { kind: 'bogus' } }))
    expect(errors).toEqual([{ message: 'The Agent host sent an unsupported message.' }])
  })

  it('fails explicitly when neither Worker implementation exists', () => {
    vi.stubGlobal('SharedWorker', undefined)
    vi.stubGlobal('Worker', undefined)

    expect(() => connectAgentWorkerTransport()).toThrow(
      'The Agent requires Worker or SharedWorker support',
    )
  })
})
