/**
 * 浏览器宿主外壳适配器：全屏状态唯一来源为 Fullscreen API，变更只通过 fullscreenchange 回流。
 */
import { shallowReadonly, shallowRef, type Ref } from 'vue'
import type { BrowserFullscreenPort, HostShell, HostShellRuntime } from '../types.js'

/**
 * 基于 Fullscreen API 端口创建宿主外壳服务。
 *
 * @param port - 浏览器全屏端口
 * @returns 外壳服务与释放函数
 */
export function createBrowserHostShell(port: BrowserFullscreenPort): HostShellRuntime {
  const fullscreenState = shallowRef(port.active)
  const supportedState = shallowRef(port.supported)
  let disposed = false

  /** 只读同步真实状态，不乐观写入请求结果。 */
  function syncFromHost(): void {
    fullscreenState.value = port.active
    supportedState.value = port.supported
  }

  const unsubscribe = port.subscribe(syncFromHost)
  const fullscreen: Readonly<Ref<boolean>> = shallowReadonly(fullscreenState)
  const fullscreenSupported: Readonly<Ref<boolean>> = shallowReadonly(supportedState)

  const shell: HostShell = {
    fullscreen,
    fullscreenSupported,
    setFullscreen(enabled) {
      if (disposed || !port.supported || enabled === port.active) return
      const pending = enabled ? port.request() : port.exit()
      void pending.then(syncFromHost, () => {
        // 用户拒绝或 API 失败时保持真实状态，不伪造切换结果。
        syncFromHost()
      })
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
      unsubscribe()
    },
  }
}
