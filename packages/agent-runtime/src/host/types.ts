/**
 * Agent 宿主的依赖端口与运行时会话契约。
 *
 * 宿主只依赖这些端口，不感知 Vue、图表或浏览器 UI；页面侧的能力经协议回路由。
 */

import type { ImageProcessor } from '@earendil-works/pi-durable/tools'
import type { ProviderDiagnostic, ProviderRuntime } from '../provider-openai-compatible/types.js'
import type { AgentSessionService } from '../sessions/session-service.js'
import type {
  AgentClientRequest,
  AgentClientResponse,
  AgentHostToClientNotification,
} from './protocol.js'
import type { AgentSettings } from './settings.js'

/** 宿主持有的持久化会话服务；关闭时释放底层存储。 */
export interface AgentRuntimeSessions {
  sessions: AgentSessionService
  close(): Promise<void>
}

/** 宿主向一个已接入页面发送消息的出口。 */
export type AgentClientSender = (
  message: AgentClientRequest | AgentClientResponse | AgentHostToClientNotification,
) => void

/** 创建宿主所需的依赖。 */
export interface AgentHostOptions {
  /** 设置文档的唯一来源。 */
  readonly settings: AgentSettings
  /** 打开持久化会话服务；由宿主环境决定底层存储。 */
  readonly createSessions: () => Promise<AgentRuntimeSessions>
  /** 宿主环境提供的图片处理器；用户图片入库前由它按模型限制适配。 */
  readonly imageProcessor: ImageProcessor
  /** 可替换的 fetch，测试与诊断用。 */
  readonly fetch?: typeof globalThis.fetch
  /** Provider 请求所处的宿主运行环境。 */
  readonly providerRuntime: ProviderRuntime
  /** 接收不含凭据的 Provider 诊断信息；省略时宿主不对外输出。 */
  readonly diagnostics?: (diagnostic: ProviderDiagnostic) => void
  /** 请求标识生成器；默认使用 `crypto.randomUUID`。 */
  readonly createId?: () => string
}
