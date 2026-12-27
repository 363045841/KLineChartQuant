/** 独立编辑器窗口桌面能力门控：移动端与平板不提供入口且拒绝打开。 */
import { createMemoryNavigationHistory } from '@vue-src/features/navigation/__tests__/memoryHistory.js'
import { createNavigationService } from '@vue-src/features/navigation/impl/createNavigationService.js'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, h, ref } from 'vue'
import { useScriptEditor } from '../useScriptEditor.js'
import { useScriptEditorWindow } from '../useScriptEditorWindow.js'

const device = vi.hoisted(() => ({
  deviceType: 'desktop' as 'desktop' | 'mobile' | 'tablet',
  resolved: true,
}))

vi.mock('@vue-src/composables/useDeviceEnvironment.js', async () => {
  const { computed } = await import('vue')
  return {
    useDeviceEnvironment: () =>
      computed(() => ({
        deviceType: device.deviceType,
        isCoarsePointer: device.deviceType !== 'desktop',
        resolved: device.resolved,
      })),
  }
})

const mounted: Array<{ app: ReturnType<typeof createApp>; dispose: () => void }> = []

function mountWindowSession() {
  const history = createMemoryNavigationHistory()
  const runtime = createNavigationService(history.port)
  let windowSession!: ReturnType<typeof useScriptEditorWindow>
  const app = createApp({
    setup() {
      const session = useScriptEditor(undefined)
      session.openBlank()
      windowSession = useScriptEditorWindow(
        session,
        ref(document.body),
        ref<'light' | 'dark'>('dark'),
        runtime.service,
      )
      return () => h('div')
    },
  })
  app.mount(document.createElement('div'))
  mounted.push({ app, dispose: () => runtime.dispose() })
  return windowSession
}

beforeEach(() => {
  device.deviceType = 'desktop'
  device.resolved = true
})

afterEach(() => {
  for (const { app, dispose } of mounted.splice(0)) {
    app.unmount()
    dispose()
  }
})

describe('useScriptEditorWindow device gating', () => {
  it.each([
    { label: 'desktop', deviceType: 'desktop' as const, resolved: true, supported: true },
    { label: 'mobile', deviceType: 'mobile' as const, resolved: true, supported: false },
    { label: 'tablet', deviceType: 'tablet' as const, resolved: true, supported: false },
    { label: 'unresolved desktop', deviceType: 'desktop' as const, resolved: false, supported: false },
  ])('$label -> supported=$supported', async ({ deviceType, resolved, supported }) => {
    device.deviceType = deviceType
    device.resolved = resolved
    const session = mountWindowSession()
    expect(session.supported.value).toBe(supported)
    if (!supported) {
      await expect(session.open('编辑脚本')).rejects.toThrow('当前设备不支持打开独立编辑器窗口')
    }
  })
})
