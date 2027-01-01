// 用户内容 part 的纯投影与归一化：展示、编辑与提交共用同一套顺序规则。
import type { AgentUserContent, ImageContent } from '../../agent-contracts.js'
import type { UserContentPart } from '../types.js'

/** 连续文本 part 的分组投影，保留原始 part 位置。 */
export interface UserContentTextGroup {
  readonly kind: 'text'
  readonly partIndex: number
  readonly text: string
}

/** 连续图片 part 的单个条目，保留原始 part 位置。 */
export interface UserContentImageEntry {
  readonly image: ImageContent
  readonly partIndex: number
}

/** 连续图片 part 的分组投影，按原顺序聚合相邻图片。 */
export interface UserContentImageGroup {
  readonly kind: 'images'
  readonly entries: readonly UserContentImageEntry[]
}

/** 有序内容分组：文本与相邻图片交替呈现，不改变 part 顺序。 */
export type UserContentGroup = UserContentTextGroup | UserContentImageGroup

type MutableUserContentGroup =
  UserContentTextGroup | { readonly kind: 'images'; readonly entries: UserContentImageEntry[] }

/**
 * 按原始 part 顺序把文本与相邻图片分组，供展示与编辑共用。
 * @param parts 有序内容 part 列表。
 * @returns 保持原始顺序的分组列表。
 */
export function groupUserContent(parts: readonly UserContentPart[]): readonly UserContentGroup[] {
  const groups: MutableUserContentGroup[] = []
  for (const [partIndex, part] of parts.entries()) {
    if (part.type === 'text') {
      groups.push({ kind: 'text', partIndex, text: part.text })
      continue
    }
    const last = groups[groups.length - 1]
    const entry: UserContentImageEntry = { image: part, partIndex }
    if (last?.kind === 'images') last.entries.push(entry)
    else groups.push({ kind: 'images', entries: [entry] })
  }
  return groups
}

/**
 * 为内容分组生成跨更新稳定的 key，使用组首 part 下标与类型。
 * @param group 内容分组。
 * @returns 稳定的 Vue 列表 key。
 */
export function userContentGroupKey(group: UserContentGroup): string {
  return group.kind === 'text'
    ? `text:${group.partIndex}`
    : `images:${group.entries[0]?.partIndex ?? ''}`
}

/**
 * 归一化待提交内容：文本裁剪并丢弃空 part，图片保持原始顺序。
 * @param parts 编辑态 part 列表。
 * @returns 可直接提交给宿主的内容列表。
 */
export function normalizeUserContent(parts: readonly UserContentPart[]): AgentUserContent {
  const normalized: UserContentPart[] = []
  for (const part of parts) {
    if (part.type === 'image') {
      normalized.push({ type: 'image', data: part.data, mimeType: part.mimeType })
      continue
    }
    const text = part.text.trim()
    if (text) normalized.push({ type: 'text', text })
  }
  return normalized
}

/**
 * 提取内容中的图片 part，按原顺序返回。
 * @param parts 有序内容 part 列表。
 * @returns 仅包含图片的列表。
 */
export function imagePartsOf(parts: readonly UserContentPart[]): readonly ImageContent[] {
  return parts.filter((part): part is ImageContent => part.type === 'image')
}

/**
 * 生成图片 part 的预览地址。
 * @param image 已校验的图片内容。
 * @returns 可直接用于 img src 的 data URL。
 */
export function imageContentUrl(image: ImageContent): string {
  return `data:${image.mimeType};base64,${image.data}`
}
