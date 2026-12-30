/**
 * Android 宿主外壳适配器测试：握手、绝对命令、状态回传、协议校验与释放。
 */
import { afterEach, describe, expect, it } from 'vitest'
import { FakeAndroidHostBridge } from '../../host-bridge/__tests__/helpers/fakeAndroidHostBridge.js'
import { createAndroidHostShell } from '../impl/createAndroidHostShell.js'
import { createHostShellRuntime } from '../impl/createHostShell.js'

afterEach(() => {
  Reflect.deleteProperty(window, 'kcqShell')
})

describe('createAndroidHostShell', () => {
  it('sends the ready handshake and consumes native state snapshots', () => {
    const bridge = new FakeAndroidHostBridge()
    const runtime = createAndroidHostShell(bridge)
    expect(bridge.parsedMessages()).toEqual([{ v: 2, type: 'ready' }])
    expect(runtime.shell.fullscreen.value).toBe(false)
    expect(runtime.shell.fullscreenSupported.value).toBe(true)

    bridge.emit(JSON.stringify({ v: 2, type: 'state', state: { fullscreen: true } }))
    expect(runtime.shell.fullscreen.value).toBe(true)

    bridge.emit(JSON.stringify({ v: 2, type: 'state', state: { fullscreen: false } }))
    expect(runtime.shell.fullscreen.value).toBe(false)
    runtime.dispose()
  })

  it('sends absolute requests, deduplicates pending commands and accepts host acks', () => {
    const bridge = new FakeAndroidHostBridge()
    const runtime = createAndroidHostShell(bridge)
    runtime.shell.setFullscreen(true)
    runtime.shell.setFullscreen(true)
    expect(bridge.parsedMessages()).toEqual([
      { v: 2, type: 'ready' },
      { v: 2, type: 'fullscreen.set', requestId: 'fullscreen-1', enabled: true },
    ])
    expect(runtime.shell.fullscreen.value).toBe(false)

    bridge.emit(
      JSON.stringify({
        v: 2,
        type: 'state',
        state: { fullscreen: true },
        requestId: 'fullscreen-1',
      }),
    )
    expect(runtime.shell.fullscreen.value).toBe(true)

    runtime.shell.setFullscreen(false)
    expect(bridge.parsedMessages().at(-1)).toEqual({
      v: 2,
      type: 'fullscreen.set',
      requestId: 'fullscreen-2',
      enabled: false,
    })
    runtime.dispose()
  })

  it('ignores malformed or unknown protocol messages', () => {
    const bridge = new FakeAndroidHostBridge()
    const runtime = createAndroidHostShell(bridge)
    bridge.emit('not-json')
    bridge.emit(JSON.stringify({ v: 1, type: 'state', state: { fullscreen: true } }))
    bridge.emit(JSON.stringify({ v: 2, type: 'state', state: { fullscreen: 'yes' } }))
    bridge.emit(JSON.stringify({ v: 2, type: 'state', state: { fullscreen: true }, requestId: 3 }))
    expect(runtime.shell.fullscreen.value).toBe(false)
    runtime.dispose()
  })

  it('selects the Android adapter when the shell bridge is injected', () => {
    const bridge = new FakeAndroidHostBridge()
    Reflect.set(window, 'kcqShell', bridge)
    const runtime = createHostShellRuntime()
    expect(bridge.messages).toHaveLength(1)
    runtime.dispose()
  })

  it('detaches its message handler on dispose', () => {
    const bridge = new FakeAndroidHostBridge()
    const runtime = createAndroidHostShell(bridge)
    runtime.dispose()
    expect(bridge.onmessage).toBeNull()
  })
})
