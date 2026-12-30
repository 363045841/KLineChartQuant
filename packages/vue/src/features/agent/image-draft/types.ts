// 用户图片草稿契约：校验、读取与数量上限统一由图片草稿模块实现。
import type { Ref } from 'vue'
import type { ImageContent } from '../agent-contracts.js'
import type { AgentCopy } from '../agent-copy/index.js'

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
export type ImageDraftCopy = Pick<
  AgentCopy,
  'imageUnsupportedModel' | 'imageLimitReached' | 'imageUnsupportedType' | 'imageReadFailed'
>

/** 创建图片草稿所需的依赖。 */
export interface ImageDraftOptions {
  /** 当前语言的文案提供者。 */
  readonly copy: () => ImageDraftCopy
  /** 当前是否允许附加图片；不支持图片的模型返回 false。 */
  readonly canAttach: () => boolean
}

/** 用户消息图片草稿：只保存最终可发送的 ImageContent，编辑与输入框共用。 */
export interface ImageDraftState {
  readonly images: Ref<ImageContent[]>
  readonly error: Ref<string>
  addFiles(files: readonly File[]): Promise<void>
  remove(index: number): void
  replace(next: readonly ImageContent[]): void
  clear(): void
}
