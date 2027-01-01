// 用户内容草稿契约：有序文本与图片 part 是唯一内容状态，草稿操作直接作用在该列表上。
import type { ComputedRef, Ref, ShallowRef } from 'vue'
import type { AgentUserContent, ImageContent, TextContent } from '../agent-contracts.js'
import type { AgentCopy } from '../agent-copy/index.js'

/** 用户内容的单个有序 part。 */
export type UserContentPart = TextContent | ImageContent

/** 可达图片类型；与 Pi 图片处理器接受的格式一致。 */
export const AGENT_IMAGE_MIME_TYPES = [
  'image/png',
  'image/jpeg',
  'image/gif',
  'image/webp',
  'image/bmp',
] as const

/** 文件选择框可接受的图片 MIME 列表。 */
export const AGENT_IMAGE_ACCEPT = AGENT_IMAGE_MIME_TYPES.join(',')

/** 图片草稿需要的界面文案。 */
export type UserContentCopy = Pick<
  AgentCopy,
  'imageUnsupportedModel' | 'imageLimitReached' | 'imageUnsupportedType' | 'imageReadFailed'
>

/** 创建用户内容草稿所需的依赖。 */
export interface UserContentDraftOptions {
  /** 当前语言的文案提供者。 */
  readonly copy: () => UserContentCopy
  /** 当前是否允许附加图片；不支持图片的模型返回 false。 */
  readonly canAttach: () => boolean
}

/** 用户消息内容草稿：part 列表既供编辑展示，也直接投影为提交内容。 */
export interface UserContentDraftState {
  /** 编辑态 part 列表；可能包含用于输入的空文本 part。 */
  readonly parts: ShallowRef<readonly UserContentPart[]>
  /** 归一化后的可提交内容：文本去除首尾空白并丢弃空文本。 */
  readonly content: ComputedRef<AgentUserContent>
  readonly error: Ref<string>
  updateText(partIndex: number, text: string): void
  addFiles(files: readonly File[]): Promise<void>
  removePart(partIndex: number): void
  replace(content: AgentUserContent): void
  clear(): void
}
