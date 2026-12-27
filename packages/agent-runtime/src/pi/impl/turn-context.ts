// 易变上下文注入：只改本次模型请求的消息，不写入会话历史。
import type { Message, TextContent, UserMessage } from '@earendil-works/pi-ai'

/** 把本轮上下文拼到当前用户消息前；没有用户消息或上下文为空时返回 undefined 表示不改写。 */
export function injectTurnContext(
  messages: readonly Message[],
  turnContext: string | undefined,
): readonly Message[] | undefined {
  if (turnContext === undefined) return undefined
  let index = -1
  for (let cursor = messages.length - 1; cursor >= 0; cursor -= 1) {
    if (messages[cursor]?.role === 'user') {
      index = cursor
      break
    }
  }
  if (index < 0) return undefined
  const message = messages[index]
  if (message?.role !== 'user') return undefined
  const next = messages.slice()
  next[index] = withTurnContext(message, turnContext)
  return next
}

/** 返回替换正文后的用户消息副本；字符串与块列表都保持原内容并前置上下文。 */
function withTurnContext(message: UserMessage, turnContext: string): UserMessage {
  if (typeof message.content === 'string') {
    return { ...message, content: `${turnContext}\n\n${message.content}` }
  }
  const prefix: TextContent = { type: 'text', text: `${turnContext}\n\n` }
  return { ...message, content: [prefix, ...message.content] }
}
