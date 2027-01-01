// 用户消息编辑的交互契约：异步提交成功后由 Bridge 在官方边界重建分支。

import type { AgentUserContent, EntryId } from '../agent-contracts.js'
import type { AgentCopy } from '../agent-copy/index.js'

export type EditMessageAction = (entryId: EntryId, content: AgentUserContent) => Promise<void>

/** 可编辑的用户条目。 */
export interface MessageEditTarget {
  readonly entryId: EntryId
  readonly content: AgentUserContent
}

export interface MessageEditOptions {
  target: () => MessageEditTarget
  disabled: () => boolean
  action: () => EditMessageAction | undefined
  failureText: () => string
  /** 当前模型是否允许图片输入；编辑表单沿用同一附件入口。 */
  canAttachImages: () => boolean
  /** 界面文案提供者，用于图片附件校验反馈。 */
  copy: () => AgentCopy
}
