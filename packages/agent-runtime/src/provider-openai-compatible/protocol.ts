// OpenAI-compatible 协议适配边界：集中协议元数据与 Pi 模型构造。

import { AGENT_RUNTIME_ERROR_CODES } from '@363045841yyt/klinechart-core'
import type {
  Model,
  ModelInputModality,
  ProviderStreams,
  SimpleStreamOptions,
} from '@earendil-works/pi-ai'
import { openAICompletionsApi } from '@earendil-works/pi-ai/api/openai-completions.lazy'
import { openAIResponsesApi } from '@earendil-works/pi-ai/api/openai-responses.lazy'
import { AgentRuntimeError } from '../contracts/errors.js'
import type { ProviderApiProtocol, ProviderReasoningEffort } from '../contracts/provider.js'
import { DEFAULT_PROVIDER_CONTEXT_WINDOW, OPENAI_COMPATIBLE_PROVIDER_ID } from './types.js'

// 推理模型在 Responses 协议里 max_output_tokens 是思考与正文的共享总预算；
// 过低会导致长链思考耗尽预算后被截断，正文一个字都产不出。
// Agent 单次推理默认可生成的最大 token 数。
const DEFAULT_MAX_TOKENS = 16_384

export interface ProviderCatalogModel {
  id: string
  name: string
  contextWindow?: number
  maxOutputTokens?: number
  reasoningEfforts?: readonly ProviderReasoningEffort[]
  defaultReasoningEffort?: ProviderReasoningEffort
  /** 模型声明的输入模态；文本始终包含，图片只在确认后包含。 */
  inputModalities: readonly ModelInputModality[]
}

export interface ProviderApiProtocolAdapter {
  readonly protocol: ProviderApiProtocol
  createApi(): ProviderStreams
  createModel(baseUrl: string, model: ProviderCatalogModel): Model<ProviderApiProtocol>
  streamOptions(options: SimpleStreamOptions): SimpleStreamOptions
}

// 构造两个 OpenAI-compatible 协议共享的 Pi 模型元数据。
function commonModel<TProtocol extends ProviderApiProtocol>(
  protocol: TProtocol,
  baseUrl: string,
  model: ProviderCatalogModel,
): Omit<Model<TProtocol>, 'compat'> {
  return {
    id: model.id,
    name: model.name,
    api: protocol,
    provider: OPENAI_COMPATIBLE_PROVIDER_ID,
    baseUrl,
    // OpenAI-compatible reasoning models may emit thinking blocks even when no vendor-specific
    // request parameter is required. Keep the capability enabled so Pi preserves those blocks.
    reasoning: true,
    input: [...model.inputModalities],
    cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
    contextWindow: model.contextWindow ?? DEFAULT_PROVIDER_CONTEXT_WINDOW,
    maxTokens: model.maxOutputTokens ?? DEFAULT_MAX_TOKENS,
  }
}

const completionsAdapter: ProviderApiProtocolAdapter = {
  protocol: 'openai-completions',
  createApi: openAICompletionsApi,
  createModel(baseUrl, model) {
    return {
      ...commonModel('openai-completions', baseUrl, model),
      compat: {
        supportsStore: false,
        supportsDeveloperRole: false,
        supportsReasoningEffort: (model.reasoningEfforts?.length ?? 0) > 0,
        supportsUsageInStreaming: false,
        maxTokensField: 'max_tokens',
      },
    }
  },
  streamOptions: (options) => options,
}

const responsesAdapter: ProviderApiProtocolAdapter = {
  protocol: 'openai-responses',
  createApi: openAIResponsesApi,
  createModel(baseUrl, model) {
    return {
      ...commonModel('openai-responses', baseUrl, model),
      compat: {
        supportsDeveloperRole: false,
        supportsLongCacheRetention: false,
        supportsStrictMode: false,
        supportsReasoningEffort: (model.reasoningEfforts?.length ?? 0) > 0,
      },
    }
  },
  // 第三方 Responses 实现通常不支持 OpenAI 的会话缓存扩展字段。
  streamOptions: (options) => ({ ...options, cacheRetention: 'none' }),
}

const protocolAdapters: Record<ProviderApiProtocol, ProviderApiProtocolAdapter> = {
  'openai-completions': completionsAdapter,
  'openai-responses': responsesAdapter,
}

// 协议选择只发生在此处，业务运行路径始终消费同一适配契约。
export function getProviderApiProtocolAdapter(
  protocol: ProviderApiProtocol,
): ProviderApiProtocolAdapter {
  const adapter = protocolAdapters[protocol]
  if (!adapter) {
    throw new AgentRuntimeError(
      AGENT_RUNTIME_ERROR_CODES.INVALID_PAYLOAD,
      'The Provider API protocol is invalid.',
    )
  }
  return adapter
}
