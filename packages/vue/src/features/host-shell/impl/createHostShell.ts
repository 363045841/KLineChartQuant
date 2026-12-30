/**
 * 宿主外壳适配器选择：优先使用 Android 注入的桥，否则使用浏览器 Fullscreen API。
 */
import { readAndroidHostBridge } from '@vue-src/features/host-bridge/impl/createAndroidHostChannel.js'
import type { HostShellRuntime } from '../types.js'
import { createAndroidHostShell } from './createAndroidHostShell.js'
import { createBrowserHostShell } from './createBrowserHostShell.js'
import { createBrowserFullscreenPort } from './browserFullscreenPort.js'

/**
 * 按当前运行环境创建宿主外壳适配器。
 *
 * @returns 外壳服务运行时
 */
export function createHostShellRuntime(): HostShellRuntime {
  const bridge = readAndroidHostBridge()
  return bridge ? createAndroidHostShell(bridge) : createBrowserHostShell(createBrowserFullscreenPort())
}
