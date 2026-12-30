/**
 * 宿主网络适配器选择：存在 Android 宿主桥时由 Kotlin 代发，否则使用浏览器原生 fetch / EventSource。
 */
import { readAndroidHostBridge } from '@vue-src/features/host-bridge/impl/createAndroidHostChannel.js'
import type { HostNetworkRuntime } from '../types.js'
import { createAndroidHostNetwork } from './createAndroidHostNetwork.js'
import { createBrowserHostNetwork } from './createBrowserHostNetwork.js'

/**
 * 按当前运行环境创建宿主网络能力。
 *
 * @returns 宿主网络运行时；Android WebView 使用 kcqShell 桥，其余环境使用浏览器原生 API
 */
export function createHostNetworkRuntime(): HostNetworkRuntime {
  const bridge = readAndroidHostBridge()
  return bridge ? createAndroidHostNetwork(bridge) : createBrowserHostNetwork()
}
