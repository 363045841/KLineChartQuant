/**
 * 宿主外壳适配器选择：优先使用 Android 注入的桥，否则使用浏览器 Fullscreen API。
 */
import type { AndroidShellBridge, HostShellRuntime } from '../types.js'
import { createAndroidHostShell } from './createAndroidHostShell.js'
import { createBrowserHostShell } from './createBrowserHostShell.js'
import { createBrowserFullscreenPort } from './browserFullscreenPort.js'

/**
 * 校验未知对象是否为 Android 注入的消息桥。
 *
 * @param value - 待检查的全局对象
 * @returns 是否为可用桥对象
 */
export function isAndroidShellBridge(value: unknown): value is AndroidShellBridge {
  if (typeof value !== 'object' || value === null) return false
  return typeof Reflect.get(value, 'postMessage') === 'function'
}

/**
 * 读取 Android 宿主注入的消息桥；浏览器或 SSR 环境返回 null。
 *
 * @returns 宿主桥或 null
 */
function readAndroidShellBridge(): AndroidShellBridge | null {
  if (typeof window === 'undefined') return null
  const candidate: unknown = Reflect.get(window, 'kcqShell')
  return isAndroidShellBridge(candidate) ? candidate : null
}

/**
 * 按当前运行环境创建宿主外壳适配器。
 *
 * @returns 外壳服务运行时
 */
export function createHostShellRuntime(): HostShellRuntime {
  const bridge = readAndroidShellBridge()
  return bridge ? createAndroidHostShell(bridge) : createBrowserHostShell(createBrowserFullscreenPort())
}
