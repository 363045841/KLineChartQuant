/**
 * Android WebView 宿主外壳适配器：通过版本化消息桥请求全屏，只消费 Kotlin 回传的状态快照。
 */
import { obtainAndroidHostChannel } from '@vue-src/features/host-bridge/impl/createAndroidHostChannel.js'
import type { AndroidShellBridge } from '@vue-src/features/host-bridge/types.js'
import { shallowReadonly, shallowRef, type Ref } from 'vue'
import type { HostShell, HostShellRuntime } from '../types.js'
import {
  encodeShellReadyMessage,
  encodeShellSetFullscreenMessage,
  parseShellStateMessage,
} from './shellProtocol.js'

/**
 * 创建 Android 宿主外壳服务；Kotlin 是系统栏与全屏状态的唯一所有者。
 *
 * @param bridge - WebView 注入的消息对象
 * @returns 外壳服务与释放函数
 */
export function createAndroidHostShell(bridge: AndroidShellBridge): HostShellRuntime {
  const channel = obtainAndroidHostChannel(bridge)
  const fullscreenState = shallowRef(false)
  const supportedState = shallowRef(true)
  let pendingRequest: { readonly requestId: string; readonly enabled: boolean } | null = null
  let requestSequence = 0
  let disposed = false

  /** 发送协议消息；宿主对象失效时显式降级为不可用，不伪造全屏状态。 */
  function send(raw: string): void {
    if (disposed || !supportedState.value) return
    try {
      channel.postMessage(raw)
    } catch {
      supportedState.value = false
    }
  }

  const handleMessage = (data: unknown): void => {
    const message = parseShellStateMessage(data)
    if (!message) return
    fullscreenState.value = message.state.fullscreen
    if (
      message.requestId === undefined ||
      (pendingRequest !== null && message.requestId === pendingRequest.requestId)
    ) {
      pendingRequest = null
    }
  }

  const unsubscribe = channel.subscribe(handleMessage)
  send(encodeShellReadyMessage())

  const fullscreen: Readonly<Ref<boolean>> = shallowReadonly(fullscreenState)
  const fullscreenSupported: Readonly<Ref<boolean>> = shallowReadonly(supportedState)

  const shell: HostShell = {
    fullscreen,
    fullscreenSupported,
    setFullscreen(enabled) {
      if (disposed || !supportedState.value) return
      if (pendingRequest?.enabled === enabled) return
      if (pendingRequest === null && enabled === fullscreenState.value) return
      requestSequence += 1
      const requestId = `fullscreen-${requestSequence}`
      pendingRequest = { requestId, enabled }
      send(encodeShellSetFullscreenMessage(requestId, enabled))
    },
    toggleFullscreen() {
      shell.setFullscreen(!fullscreenState.value)
    },
  }

  return {
    shell,
    dispose() {
      if (disposed) return
      disposed = true
      pendingRequest = null
      unsubscribe()
    },
  }
}
