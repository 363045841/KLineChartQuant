/**
 * 浏览器宿主外壳适配器测试：状态只跟随 Fullscreen API，失败不伪造切换结果。
 */
import { describe, expect, it, vi } from 'vitest'
import { createBrowserHostShell } from '../impl/createBrowserHostShell.js'
import type { BrowserFullscreenPort } from '../types.js'

interface FakePortOptions {
  readonly supported?: boolean
  readonly active?: boolean
  readonly rejectRequest?: boolean
  readonly rejectExit?: boolean
}

function createFakePort(options: FakePortOptions = {}) {
  let active = options.active ?? false
  let supported = options.supported ?? true
  const listeners = new Set<() => void>()
  const emit = () => {
    for (const listener of listeners) listener()
  }
  const request = vi.fn(() => {
    if (options.rejectRequest) return Promise.reject(new Error('Fullscreen request denied.'))
    active = true
    emit()
    return Promise.resolve()
  })
  const exit = vi.fn(() => {
    if (options.rejectExit) return Promise.reject(new Error('Fullscreen exit denied.'))
    active = false
    emit()
    return Promise.resolve()
  })
  const port: BrowserFullscreenPort = {
    get supported() {
      return supported
    },
    get active() {
      return active
    },
    request,
    exit,
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }
  return {
    port,
    request,
    exit,
    emit,
    setActive(next: boolean) {
      active = next
      emit()
    },
    setSupported(next: boolean) {
      supported = next
      emit()
    },
    listenerCount: () => listeners.size,
  }
}

describe('createBrowserHostShell', () => {
  it('reads the initial Fullscreen API state and follows external fullscreen changes', () => {
    const fake = createFakePort({ active: true })
    const runtime = createBrowserHostShell(fake.port)
    expect(runtime.shell.fullscreen.value).toBe(true)
    expect(runtime.shell.fullscreenSupported.value).toBe(true)

    fake.setActive(false)
    expect(runtime.shell.fullscreen.value).toBe(false)

    runtime.dispose()
    expect(fake.listenerCount()).toBe(0)
  })

  it('requests absolute state and mirrors the host result for both directions', async () => {
    const fake = createFakePort()
    const runtime = createBrowserHostShell(fake.port)

    runtime.shell.setFullscreen(true)
    expect(fake.request).toHaveBeenCalledOnce()
    await Promise.resolve()
    expect(runtime.shell.fullscreen.value).toBe(true)

    runtime.shell.setFullscreen(false)
    expect(fake.exit).toHaveBeenCalledOnce()
    await Promise.resolve()
    expect(runtime.shell.fullscreen.value).toBe(false)
    runtime.dispose()
  })

  it('keeps the real state when the browser rejects or does not support fullscreen', async () => {
    const rejected = createFakePort({ rejectRequest: true })
    const rejectedRuntime = createBrowserHostShell(rejected.port)
    rejectedRuntime.shell.toggleFullscreen()
    await Promise.resolve()
    await Promise.resolve()
    expect(rejectedRuntime.shell.fullscreen.value).toBe(false)
    rejectedRuntime.dispose()

    const unsupported = createFakePort({ supported: false })
    const unsupportedRuntime = createBrowserHostShell(unsupported.port)
    expect(unsupportedRuntime.shell.fullscreenSupported.value).toBe(false)
    unsupportedRuntime.shell.setFullscreen(true)
    expect(unsupported.request).not.toHaveBeenCalled()
    unsupportedRuntime.dispose()
  })
})
