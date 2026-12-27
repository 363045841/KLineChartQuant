/** 浏览器 History API 端口：只负责把层栈快照读写到 history.state。 */
import type { NavigationHistoryPort, NavigationLayer } from '../types.js'
import { readNavigationState, writeNavigationState } from './historyState.js'

/**
 * 创建绑定到指定 window 的 history 端口。
 * @param win 浏览器 window；导航服务只在客户端创建。
 * @returns 导航服务使用的事件与存储端口。
 */
export function createBrowserNavigationHistoryPort(win: Window): NavigationHistoryPort {
  return {
    read() {
      return readNavigationState(win.history.state)
    },
    push(layers: readonly NavigationLayer[]) {
      const next = writeNavigationState(win.history.state, layers)
      win.history.pushState(next, '', win.location.href)
    },
    replace(layers: readonly NavigationLayer[]) {
      const next = writeNavigationState(win.history.state, layers)
      win.history.replaceState(next, '', win.location.href)
    },
    go(delta: number) {
      win.history.go(delta)
    },
    subscribe(listener) {
      const onPopState = (event: PopStateEvent): void => {
        listener(readNavigationState(event.state))
      }
      win.addEventListener('popstate', onPopState)
      return () => win.removeEventListener('popstate', onPopState)
    },
  }
}
