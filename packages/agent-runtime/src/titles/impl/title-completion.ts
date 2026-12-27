// 标题模型调用辅助：复用运行计划的模型与流参数，并提取助手文本。
import { assistantMessageText } from '../../pi/impl/message-text.js'
import type { AgentRunPlan } from '../../pi/types.js'
import {
  TITLE_COMPLETION_MAX_TOKENS,
  TITLE_COMPLETION_TEMPERATURE,
  type TitleRequest,
} from './title-text.js'

/**
 * 用运行计划中的模型与流参数发起一次标题生成请求。
 * 不传 reasoning 选项，Pi 默认使用 off 并按模型能力收敛到最低可用档位。
 * @param plan 首次运行冻结的计划。
 * @param request 标题生成提示词。
 * @param now 当前时间戳，用于用户消息时间。
 * @returns 模型文本；错误时返回 undefined。
 */
export async function completeTitleWithPlan(
  plan: AgentRunPlan,
  request: TitleRequest,
  now: () => number,
): Promise<string | undefined> {
  const message = await plan.models.completeSimple(
    plan.model,
    {
      systemPrompt: request.systemPrompt,
      messages: [{ role: 'user', content: request.userPrompt, timestamp: now() }],
    },
    {
      ...plan.streamOptions,
      temperature: TITLE_COMPLETION_TEMPERATURE,
      maxTokens: TITLE_COMPLETION_MAX_TOKENS,
    },
  )
  return assistantMessageText(message)
}
