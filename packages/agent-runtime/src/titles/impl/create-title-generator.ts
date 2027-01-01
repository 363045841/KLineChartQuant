// 宿主标题生成器：按设置选择跟随运行模型或固定模型，并统一清洗模型输出。
import { AGENT_RUNTIME_ERROR_CODES } from '@363045841yyt/klinechart-core'
import { AgentRuntimeError } from '../../contracts/errors.js'
import type { ResolvedProviderModel } from '../../contracts/provider.js'
import { resolveModelPreference } from '../../contracts/provider.js'
import { projectProviderModelRuntime } from '../../host/impl/agent-settings.js'
import type { AgentProvider, AgentSettings } from '../../host/settings.js'
import type { OpenAiCompatibleRuntimeSupport } from '../../provider-openai-compatible/runtime.js'
import type { TitleGenerator } from '../types.js'
import { completeTitleWithPlan } from './title-completion.js'
import {
  createTitleRequest,
  normalizeGeneratedTitle,
  TITLE_COMPLETION_MAX_TOKENS,
  TITLE_COMPLETION_TEMPERATURE,
  type TitleRequest,
} from './title-text.js'

/** 创建标题生成器所需的宿主端口。 */
export interface CreateTitleGeneratorOptions {
  /** 设置文档的唯一读取入口。 */
  readonly settings: Pick<AgentSettings, 'read'>
  /** Provider 运行时支持，用于调用固定标题模型。 */
  readonly support: Pick<OpenAiCompatibleRuntimeSupport, 'completeText'>
  /** 当前时间戳；测试可替换。 */
  readonly now?: () => number
}

/**
 * 用固定标题模型发起一次补全；模型与凭据必须已在设置文档中可用。
 * @param resolved 已解析的固定模型与 Provider。
 * @param request 标题生成提示词。
 * @param options 宿主端口。
 * @returns 模型原始文本；模型错误时返回 undefined。
 */
async function completeWithFixedModel(
  resolved: ResolvedProviderModel<AgentProvider>,
  request: TitleRequest,
  options: CreateTitleGeneratorOptions,
): Promise<string | undefined> {
  const runtime = projectProviderModelRuntime(resolved.provider, resolved.model)
  if (!runtime) {
    throw new AgentRuntimeError(
      AGENT_RUNTIME_ERROR_CODES.PROVIDER_NOT_CONFIGURED,
      'Configure the title summarization Provider before generating a title.',
    )
  }
  return options.support.completeText({
    settings: runtime.settings,
    apiKey: runtime.apiKey,
    systemPrompt: request.systemPrompt,
    prompt: request.userPrompt,
    temperature: TITLE_COMPLETION_TEMPERATURE,
    maxTokens: TITLE_COMPLETION_MAX_TOKENS,
  })
}

/**
 * 创建宿主标题生成器。
 * @param options 设置读取、Provider 运行时与时钟。
 * @returns 标题生成端口实现。
 */
export function createTitleGenerator(options: CreateTitleGeneratorOptions): TitleGenerator {
  const now = options.now ?? Date.now
  return {
    async generate(input) {
      const document = await options.settings.read()
      const request = createTitleRequest(input.prompt, input.answer)
      const resolved =
        document.titleModelPreference.kind === 'fixed'
          ? resolveModelPreference(document.providers, document.titleModelPreference)
          : null
      const raw = resolved
        ? await completeWithFixedModel(resolved, request, options)
        : await completeTitleWithPlan(input.plan, request, now)
      if (raw === undefined) return undefined
      return normalizeGeneratedTitle(raw)
    },
  }
}
