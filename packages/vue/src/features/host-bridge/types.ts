/**
 * Android WebView 宿主桥契约：单个 kcqShell 消息对象由多项宿主能力复用。
 */

/** Android WebView 注入的消息对象；与 Kotlin ShellBridge 协议 v2 对应。 */
export interface AndroidShellBridge {
  postMessage(message: string): void
  onmessage: ((event: { readonly data: unknown }) => void) | null
}

/** 单个页面对宿主桥的订阅与发送通道；多个宿主能力共享同一 onmessage 分发点。 */
export interface AndroidHostChannel {
  postMessage(message: string): void
  subscribe(listener: (data: unknown) => void): () => void
}

/** 宿主桥协议版本；Kotlin 与 Web 必须保持一致。 */
export const SHELL_PROTOCOL_VERSION = 2 as const

/** 协议版本字面量类型。 */
export type ShellProtocolVersion = typeof SHELL_PROTOCOL_VERSION
