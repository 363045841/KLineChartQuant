/**
 * Android 宿主网络适配器测试：请求往返、取消、SSE 回流、释放与宿主通道复用。
 */
import { afterEach, describe, expect, it } from 'vitest'
import { FakeAndroidHostBridge } from '../../host-bridge/__tests__/helpers/fakeAndroidHostBridge.js'
import { isRecord } from '../../host-bridge/impl/protocol.js'
import { createHostShellRuntime } from '../../host-shell/impl/createHostShell.js'
import { createAndroidHostNetwork } from '../impl/createAndroidHostNetwork.js'
import { createHostNetworkRuntime } from '../impl/createHostNetwork.js'

/** 从已发送消息中读取 requestId；解析失败直接让测试失败而不是静默跳过。 */
function requestIdOf(message: unknown): string {
  if (!isRecord(message)) throw new Error('Expected object protocol message')
  const requestId = message.requestId
  if (typeof requestId !== 'string') throw new Error('Expected string requestId')
  return requestId
}

afterEach(() => {
  Reflect.deleteProperty(window, 'kcqShell')
})

describe('createAndroidHostNetwork', () => {
  it('serializes a fetch request and resolves the host response', async () => {
    const bridge = new FakeAndroidHostBridge()
    const runtime = createAndroidHostNetwork(bridge)
    try {
      const pending = runtime.fetchImpl('http://192.168.10.5:8080/api/v2/probe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{"sourceId":"gotdx"}',
      })
      expect(bridge.parsedMessages()).toEqual([
        {
          v: 2,
          type: 'http.request',
          requestId: expect.any(String),
          url: 'http://192.168.10.5:8080/api/v2/probe',
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: '{"sourceId":"gotdx"}',
        },
      ])
      const requestId = requestIdOf(bridge.parsedMessages()[0])
      bridge.emit(
        JSON.stringify({
          v: 2,
          type: 'http.response',
          requestId,
          status: 200,
          statusText: 'OK',
          body: '{"data":{"ready":true}}',
        }),
      )
      const response = await pending
      expect(response.status).toBe(200)
      expect(response.ok).toBe(true)
      expect(await response.json()).toEqual({ data: { ready: true } })
    } finally {
      runtime.dispose()
    }
  })

  it('turns host error kinds into TypeError only for native network failures', async () => {
    const bridge = new FakeAndroidHostBridge()
    const runtime = createAndroidHostNetwork(bridge)
    try {
      const networkPending = runtime.fetchImpl('http://192.168.10.5:8080/api')
      const networkId = requestIdOf(bridge.parsedMessages().at(-1))
      bridge.emit(
        JSON.stringify({
          v: 2,
          type: 'http.error',
          requestId: networkId,
          kind: 'network',
          message: 'connect failed',
        }),
      )
      await expect(networkPending).rejects.toBeInstanceOf(TypeError)

      const policyPending = runtime.fetchImpl('http://192.168.10.5:8080/api')
      const policyId = requestIdOf(bridge.parsedMessages().at(-1))
      bridge.emit(
        JSON.stringify({
          v: 2,
          type: 'http.error',
          requestId: policyId,
          kind: 'policy',
          message: 'blocked',
        }),
      )
      await expect(policyPending).rejects.toThrow('blocked')
    } finally {
      runtime.dispose()
    }
  })

  it('sends an abort command and rejects with the signal reason when aborted', async () => {
    const bridge = new FakeAndroidHostBridge()
    const runtime = createAndroidHostNetwork(bridge)
    try {
      const controller = new AbortController()
      const pending = runtime.fetchImpl('http://192.168.10.5:8080/api', {
        signal: controller.signal,
      })
      const requestId = requestIdOf(bridge.parsedMessages()[0])
      controller.abort()
      await expect(pending).rejects.toMatchObject({ name: 'AbortError' })
      expect(bridge.parsedMessages().at(-1)).toEqual({
        v: 2,
        type: 'http.abort',
        requestId,
      })

      const alreadyAborted = new AbortController()
      alreadyAborted.abort()
      const messagesBefore = bridge.messages.length
      await expect(
        runtime.fetchImpl('http://192.168.10.5:8080/api', {
          signal: alreadyAborted.signal,
        }),
      ).rejects.toMatchObject({ name: 'AbortError' })
      expect(bridge.messages).toHaveLength(messagesBefore)
    } finally {
      runtime.dispose()
    }
  })

  it('forwards SSE lifecycle events and sends a close command on cancellation', () => {
    const bridge = new FakeAndroidHostBridge()
    const runtime = createAndroidHostNetwork(bridge)
    try {
      const opened = { count: 0 }
      const data: string[] = []
      const errors = { count: 0 }
      const stream = runtime.openEventStream('http://192.168.10.5:8080/stream', {
        onOpen: () => {
          opened.count += 1
        },
        onData: (value) => data.push(value),
        onError: () => {
          errors.count += 1
        },
      })
      const requestId = requestIdOf(bridge.parsedMessages()[0])
      bridge.emit(JSON.stringify({ v: 2, type: 'stream.opened', requestId }))
      bridge.emit(JSON.stringify({ v: 2, type: 'stream.data', requestId, data: '{"type":"quote"}' }))
      bridge.emit(JSON.stringify({ v: 2, type: 'stream.error', requestId, message: 'ended' }))
      expect(opened.count).toBe(1)
      expect(data).toEqual(['{"type":"quote"}'])
      expect(errors.count).toBe(1)
      // 宿主已上报错误后，释放句柄不再重复发送关闭命令。
      stream.close()
      expect(bridge.messages).toHaveLength(1)

      const second = runtime.openEventStream('http://192.168.10.5:8080/stream', {
        onOpen: () => {},
        onData: () => {},
        onError: () => {},
      })
      const secondId = requestIdOf(bridge.parsedMessages().at(-1))
      second.close()
      expect(bridge.parsedMessages().at(-1)).toEqual({
        v: 2,
        type: 'stream.close',
        requestId: secondId,
      })
    } finally {
      runtime.dispose()
    }
  })

  it('cancels in-flight requests and streams on dispose', async () => {
    const bridge = new FakeAndroidHostBridge()
    const runtime = createAndroidHostNetwork(bridge)
    const pending = runtime.fetchImpl('http://192.168.10.5:8080/api')
    runtime.openEventStream('http://192.168.10.5:8080/stream', {
      onOpen: () => {},
      onData: () => {},
      onError: () => {},
    })
    runtime.dispose()
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' })
    expect(
      bridge.parsedMessages().map((message) => {
        if (!isRecord(message) || typeof message.type !== 'string') {
          throw new Error('Expected protocol message with type')
        }
        return message.type
      }),
    ).toEqual(['http.request', 'stream.open', 'http.abort', 'stream.close'])
    expect(bridge.onmessage).toBeNull()
  })

  it('shares one host channel with the shell adapter and selects it when kcqShell exists', async () => {
    const bridge = new FakeAndroidHostBridge()
    Reflect.set(window, 'kcqShell', bridge)
    const shell = createHostShellRuntime()
    const network = createHostNetworkRuntime()
    const pending = network.fetchImpl('http://192.168.10.5:8080/api')
    const requestId = requestIdOf(bridge.parsedMessages().at(-1))
    shell.dispose()
    expect(bridge.onmessage).not.toBeNull()
    bridge.emit(
      JSON.stringify({
        v: 2,
        type: 'http.response',
        requestId,
        status: 200,
        statusText: 'OK',
        body: '{}',
      }),
    )
    await expect(pending).resolves.toHaveProperty('status', 200)
    network.dispose()
    expect(bridge.onmessage).toBeNull()
  })
})
