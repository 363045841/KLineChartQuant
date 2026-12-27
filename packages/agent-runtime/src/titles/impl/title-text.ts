// 标题文本规则：派生、清洗、长度约束与标题生成提示词都在本模块维护。
import type { KqSessionTitle } from '../../sessions/session-docs.js'

/** 无标题会话的显示文案；与既有默认标题保持一致。 */
export const DEFAULT_SESSION_TITLE = 'New session'

/** 从首条用户输入派生的自动标题最大字符数（按 Unicode 码点计）。 */
const DERIVED_TITLE_MAX_LENGTH = 40
/** 模型生成标题的字符上限，避免长回复破坏侧栏布局。 */
const GENERATED_TITLE_MAX_LENGTH = 60
/** 标题生成提示词中单段输入的最大字符数，控制辅助调用成本。 */
const TITLE_PROMPT_INPUT_LIMIT = 1_500
// 模型生成标题使用的固定提示词，要求输出纯标题且跟随对话语言。
const TITLE_SYSTEM_PROMPT =
  'You write short titles for a financial chart analysis conversation. Reply with only the title: 2-6 words in English or 8-20 Chinese characters, in the same language as the user message. Use sentence case, no quotes, markdown, trailing punctuation, or explanation.'

/** 标题生成请求的两段文本。 */
export interface TitleRequest {
  readonly systemPrompt: string
  readonly userPrompt: string
}

/**
 * 把 KqSessionTitle 状态投影成 UI 显示字符串。
 * @param title 会话文档中的标题状态。
 * @returns 始终非空的显示标题。
 */
export function sessionTitleText(title: KqSessionTitle): string {
  return title.kind === 'untitled' ? DEFAULT_SESSION_TITLE : title.text
}

/**
 * 截取 Unicode 码点前缀；超出上限时保留尾部省略号。
 * @param value 原文。
 * @param maxLength 最大码点数。
 * @param ellipsis 是否追加省略号。
 * @returns 截断后的文本。
 */
function truncateCodePoints(value: string, maxLength: number, ellipsis: boolean): string {
  const points = Array.from(value)
  if (points.length <= maxLength) return value
  if (!ellipsis) return points.slice(0, maxLength).join('').trimEnd()
  return `${points.slice(0, Math.max(0, maxLength - 1)).join('').trimEnd()}…`
}

/**
 * 从首条用户输入派生立即可用的自动标题：取首个非空行并压缩空白。
 * @param prompt 首条用户输入。
 * @returns 非空时返回派生标题；纯空白输入返回 undefined。
 */
export function deriveSessionTitle(prompt: string): string | undefined {
  const line = prompt
    .split(/\r?\n/)
    .map((value) => value.trim())
    .find((value) => value.length > 0)
  if (!line) return undefined
  return truncateCodePoints(line.replace(/\s+/g, ' '), DERIVED_TITLE_MAX_LENGTH, true)
}

/**
 * 清洗模型输出为标题：只取首个非空行，去掉成对引号与 `Title:` 前缀，限制长度。
 * @param raw 模型返回的原始文本。
 * @returns 可用标题；没有有效文本时返回 undefined。
 */
export function normalizeGeneratedTitle(raw: string): string | undefined {
  const line = raw
    .split(/\r?\n/)
    .map((value) => value.trim())
    .find((value) => value.length > 0)
  if (!line) return undefined
  let text = line.replace(/\s+/g, ' ').trim()
  const quotePairs = [
    ['"', '"'],
    ["'", "'"],
    ['`', '`'],
    ['“', '”'],
    ['‘', '’'],
  ] as const
  let stripped = true
  while (stripped && text.length >= 2) {
    stripped = false
    for (const [open, close] of quotePairs) {
      if (text.startsWith(open) && text.endsWith(close)) {
        text = text.slice(open.length, text.length - close.length).trim()
        stripped = true
        break
      }
    }
  }
  text = text.replace(/^(?:title|标题)\s*[:：]\s*/i, '').trim()
  if (!text) return undefined
  return truncateCodePoints(text, GENERATED_TITLE_MAX_LENGTH, false)
}

/**
 * 构造标题生成请求：把首轮对话框成待命名文本，模型只输出标题。
 * @param prompt 首条用户输入。
 * @param answer 首个助手回答正文。
 * @returns 系统提示词与用户消息。
 */
export function createTitleRequest(prompt: string, answer: string): TitleRequest {
  const firstMessage = truncateCodePoints(prompt.trim(), TITLE_PROMPT_INPUT_LIMIT, false)
  const reply = truncateCodePoints(answer.trim(), TITLE_PROMPT_INPUT_LIMIT, false)
  const lines = [
    'Name this conversation from the first exchange. Reply with only the title.',
    '',
    '<first_user_message>',
    firstMessage,
    '</first_user_message>',
  ]
  if (reply) {
    lines.push('', '<first_assistant_reply>', reply, '</first_assistant_reply>')
  }
  return { systemPrompt: TITLE_SYSTEM_PROMPT, userPrompt: lines.join('\n') }
}

/** 标题生成请求使用的固定采样参数；保持低温并在主模型与固定模型间一致。 */
export const TITLE_COMPLETION_TEMPERATURE = 0.2
/** 标题生成请求的输出预算；标题很短，预算只防异常长输出。 */
export const TITLE_COMPLETION_MAX_TOKENS = 256
