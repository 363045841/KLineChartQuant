// OpenAI-compatible Provider 的运行时配置、存储边界与诊断数据契约。

import type { ModelInputModality } from '@earendil-works/pi-ai'
import type { ProviderCredentialStore } from '../contracts/credentials.js'
import type { ProviderApiProtocol, ProviderReasoningEffort } from '../contracts/provider.js'

// 凭据边界属于宿主契约，定义在 contracts；这里转出以保持现有导入路径可用。
export type { ProviderCredentialStore } from '../contracts/credentials.js'

export const OPENAI_COMPATIBLE_PROVIDER_ID = 'openai-compatible'
/** 在 UI 中展示的 Provider 名称。 */
export const OPENAI_COMPATIBLE_PROVIDER_LABEL = 'OpenAI-compatible'
/** Provider 未声明模型容量时使用的上下文窗口回退值。 */
export const DEFAULT_PROVIDER_CONTEXT_WINDOW = 1_000_000

/** Provider 请求所处的宿主运行环境；决定传输失败的诊断口径。 */
export type ProviderRuntime = 'browser' | 'node'

/** OpenAI-compatible Provider 的已选模型投影；由宿主文档生成，不单独持久化。 */
export interface OpenAiCompatibleProviderSettings {
  /** 不含末尾斜杠的 Provider API 根地址。 */
  baseUrl: string
  /** 附加的请求头只用于对话请求；目录请求不带。 */
  headers: Record<string, string>
  /** 已验证的模型 ID。 */
  modelId: string
  /** 用于界面展示的模型名称。 */
  modelName: string
  /** 已验证模型的上下文窗口；Provider 未声明时由运行时应用回退值。 */
  contextWindow?: number
  /** 已验证模型单次可生成的最大 token 数。 */
  maxOutputTokens: number
  /** 模型支持的思考强度；不支持时为空数组。 */
  reasoningEfforts: readonly ProviderReasoningEffort[]
  /** 当前 Profile 选择的思考强度。 */
  reasoningEffort?: ProviderReasoningEffort
  /** 模型可接收的输入模态；文本始终包含，图片只在声明或目录确认后包含。 */
  inputModalities: readonly ModelInputModality[]
  protocol: ProviderApiProtocol
}

/** 定义 Provider 非敏感设置的读取边界。 */
export interface ProviderSettingsStore {
  /** 读取设置；尚未配置时返回 undefined。 */
  read(signal?: AbortSignal): Promise<OpenAiCompatibleProviderSettings | undefined>
}

/** 单次非会话文本补全输入；显式给出模型设置与凭据，不读取全局已选模型。 */
export interface OpenAiCompatibleTextCompletionInput {
  /** 目标 Provider 连接与模型设置。 */
  readonly settings: OpenAiCompatibleProviderSettings
  /** 目标 Provider 的 API Key。 */
  readonly apiKey: string
  readonly systemPrompt: string
  readonly prompt: string
  readonly temperature?: number
  readonly maxTokens?: number
}

/** 一次模型目录请求的输入。 */
export interface ProviderModelsInput {
  baseUrl: string
  apiKey?: string
}

/** 单个 Provider HTTP 或流式请求阶段的脱敏诊断记录。 */
export interface ProviderDiagnostic {
  /** 当前诊断所处的请求生命周期阶段。 */
  phase: 'request' | 'response' | 'retry' | 'failure'
  /** 请求 HTTP 方法。 */
  method: string
  /** 已移除认证与查询参数的请求地址。 */
  url: string
  /** 从 1 开始计数的请求尝试次数。 */
  attempt: number
  /** 响应状态码。 */
  status?: number
  /** 响应 Content-Type。 */
  contentType?: string
  /** 本次请求耗时。 */
  durationMs?: number
  /** 归一化后的 Agent 运行时错误码。 */
  code?: string
  /** 发起请求的 Agent 流程阶段。 */
  stage?: 'catalog' | 'stream'
  /** 无法解析的响应体字节数。 */
  responseBodyBytes?: number
  /** 无法解析的响应体外形，用于排查协议不兼容。 */
  responseBodyShape?: 'empty' | 'json-like' | 'sse' | 'html' | 'other'
}

/** 创建 OpenAI-compatible 运行时支持对象所需的可注入依赖。 */
export interface OpenAiCompatibleRuntimeOptions {
  /** API Key 存储实现。 */
  credentials: ProviderCredentialStore
  /** Provider 设置存储实现。 */
  settings: ProviderSettingsStore
  /** 请求所处的宿主运行环境。 */
  runtime: ProviderRuntime
  /** 可替换的 fetch 实现，便于宿主适配和测试。 */
  fetch?: typeof globalThis.fetch
  /** 时钟函数，便于测试稳定的时间相关行为。 */
  now?: () => number
  /** 可取消的延时函数，用于 HTTP 重试等待。 */
  sleep?: (milliseconds: number, signal?: AbortSignal) => Promise<void>
  /** 单次 HTTP 请求超时时间。 */
  requestTimeoutMs?: number
  /** 可重试请求的最大重试次数。 */
  maxRetries?: number
  /** 服务端 Retry-After 的最大等待上限。 */
  maxRetryDelayMs?: number
  /** 接收不含凭据的 Provider 请求诊断信息。 */
  diagnostics?: (diagnostic: ProviderDiagnostic) => void
  /** 根据当前运行上下文提供可用工具；模式过滤由宿主完成。 */
  tools?: (
    input: import('../application/types.js').RunPlanInput,
  ) =>
    | readonly import('../pi/types.js').RuntimeToolDefinition[]
    | Promise<readonly import('../pi/types.js').RuntimeToolDefinition[]>
}
