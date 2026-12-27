// Pi 消息文本提取：把正常结束的助手消息投影为纯文本，错误或中止视为没有文本。
import type { AssistantMessage } from '@earendil-works/pi-ai'
import { contentText } from '@earendil-works/pi-ai'

/**
 * 读取助手消息的文本正文。
 * @param message Pi 助手消息。
 * @returns 正常结束时的文本内容；错误或中止时返回 undefined。
 */
export function assistantMessageText(message: AssistantMessage): string | undefined {
  if (message.stopReason === 'error' || message.stopReason === 'aborted') return undefined
  return contentText(message.content)
}
