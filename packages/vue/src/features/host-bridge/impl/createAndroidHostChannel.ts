/**
 * Android 宿主桥通道：为 kcqShell 建立唯一 onmessage 分发点，多个宿主能力共享同一通道。
 */
import type { AndroidHostChannel, AndroidShellBridge } from '../types.js'

const channels = new WeakMap<AndroidShellBridge, AndroidHostChannel>()

/**
 * 校验未知对象是否为 Android 注入的消息桥。
 *
 * @param value - 待检查对象
 * @returns 是否为可用桥对象
 */
function isAndroidHostBridge(value: unknown): value is AndroidShellBridge {
  if (typeof value !== 'object' || value === null) return false
  return typeof Reflect.get(value, 'postMessage') === 'function'
}

/**
 * 读取 Android 宿主注入的消息桥；浏览器或 SSR 环境返回 null。
 *
 * @returns 宿主桥或 null
 */
export function readAndroidHostBridge(): AndroidShellBridge | null {
  if (typeof window === 'undefined') return null
  const candidate: unknown = Reflect.get(window, 'kcqShell')
  return isAndroidHostBridge(candidate) ? candidate : null
}

/**
 * 取得指定桥对象的共享分发通道。
 *
 * 同一桥对象重复调用返回同一通道；最后一个订阅者释放时解除 onmessage 并移除登记，
 * 之后再次获取会创建新通道，避免页面重载后残留旧监听。
 *
 * @param bridge - WebView 注入的消息对象
 * @returns 可订阅、可发送的宿主桥通道
 */
export function obtainAndroidHostChannel(bridge: AndroidShellBridge): AndroidHostChannel {
  const existing = channels.get(bridge)
  if (existing) return existing
  const listeners = new Set<(data: unknown) => void>()
  let closed = false
  const dispatch = (event: { readonly data: unknown }): void => {
    for (const listener of [...listeners]) listener(event.data)
  }
  const channel: AndroidHostChannel = {
    postMessage(message) {
      if (closed) throw new Error('Android host channel is closed')
      bridge.postMessage(message)
    },
    subscribe(listener) {
      if (closed) throw new Error('Android host channel is closed')
      listeners.add(listener)
      if (bridge.onmessage !== dispatch) bridge.onmessage = dispatch
      let subscribed = true
      return () => {
        if (!subscribed) return
        subscribed = false
        listeners.delete(listener)
        if (listeners.size === 0) {
          closed = true
          if (bridge.onmessage === dispatch) bridge.onmessage = null
          channels.delete(bridge)
        }
      }
    },
  }
  channels.set(bridge, channel)
  return channel
}
