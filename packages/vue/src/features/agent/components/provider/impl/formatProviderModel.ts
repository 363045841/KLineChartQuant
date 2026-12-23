// 提供商模型元信息的紧凑格式化：上下文、输出上限与推理能力提示。
import type { ProviderModelView } from '@vue-src/features/agent/agent-contracts.js'
import type { AgentCopy } from '@vue-src/features/agent/agent-copy/index.js'

/** 按界面语言把 token 数格式化为紧凑数字。 */
export function formatCompactNumber(value: number, locale: string): string {
  return new Intl.NumberFormat(locale, {
    notation: 'compact',
    compactDisplay: 'short',
    maximumFractionDigits: 1,
    minimumFractionDigits: 0,
  }).format(value)
}

/** 合并上下文与输出上限为一条紧凑摘要；缺失字段直接省略。 */
export function formatModelTokenSummary(
  model: ProviderModelView,
  copy: AgentCopy,
  locale: string,
): string {
  const parts: string[] = []
  if (model.contextWindow) {
    parts.push(`${formatCompactNumber(model.contextWindow, locale)} ${copy.contextWindow}`)
  }
  if (model.maxOutputTokens) {
    parts.push(`${formatCompactNumber(model.maxOutputTokens, locale)} ${copy.outputTokens}`)
  }
  return parts.join(' · ')
}

/** 推理能力提示；没有声明推理档位时返回空串。 */
export function formatModelReasoningLabel(model: ProviderModelView, copy: AgentCopy): string {
  if (!model.reasoningEfforts?.length) return ''
  return `${copy.reasoningEffort}: ${model.reasoningEfforts.join(' / ')}`
}
