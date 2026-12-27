/**
 * 宿主外壳能力契约：Web 只读取全屏状态并请求切换，浏览器与 Android 各自提供适配器。
 */
import type { InjectionKey, Ref } from 'vue'

/** Android WebView 注入的消息对象；与 Kotlin ShellBridge 的协议 v1 对应。 */
export interface AndroidShellBridge {
  postMessage(message: string): void
  onmessage: ((event: { readonly data: unknown }) => void) | null
}

/** 宿主全屏能力；状态只由适配器依据真实宿主事件更新。 */
export interface HostShell {
  readonly fullscreen: Readonly<Ref<boolean>>
  readonly fullscreenSupported: Readonly<Ref<boolean>>
  setFullscreen(enabled: boolean): void
  toggleFullscreen(): void
}

/** 适配器实例与释放能力；由 Provider 生命周期持有。 */
export interface HostShellRuntime {
  readonly shell: HostShell
  dispose(): void
}

/** 浏览器 Fullscreen API 端口；仅适配器与测试使用。 */
export interface BrowserFullscreenPort {
  readonly supported: boolean
  readonly active: boolean
  request(): Promise<void>
  exit(): Promise<void>
  subscribe(listener: () => void): () => void
}

/** 宿主完整状态快照；消息协议中只传这一份状态，不传派生字段。 */
export interface ShellStateSnapshot {
  readonly fullscreen: boolean
}

/** 宿主发回 Web 的合法状态消息。 */
export interface ShellStateMessage {
  readonly v: 1
  readonly type: 'state'
  readonly state: ShellStateSnapshot
  readonly requestId?: string
}

export const HOST_SHELL: InjectionKey<HostShell> = Symbol('host-shell')
