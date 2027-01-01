// 用户内容草稿实现：有序 part 列表是唯一内容状态，图片文件读取后直接成为图片 part。
import { computed, ref, shallowRef } from 'vue'
import type { AgentUserContent, ImageContent } from '../../agent-contracts.js'
import { AGENT_MAX_USER_IMAGES } from '../../agent-contracts.js'
import type { UserContentDraftOptions, UserContentDraftState, UserContentPart } from '../types.js'
import { parseImageMime, readImageFile } from './image-files.js'
import { normalizeUserContent } from './user-content.js'

/** 创建可编辑 part 列表：没有文本 part 时前置一个空文本入口，串行化后自然丢弃。 */
function editableParts(content: readonly UserContentPart[]): UserContentPart[] {
  const parts: UserContentPart[] = content.map((part) =>
    part.type === 'image'
      ? { type: 'image', data: part.data, mimeType: part.mimeType }
      : { type: 'text', text: part.text },
  )
  if (!parts.some((part) => part.type === 'text')) {
    parts.unshift({ type: 'text', text: '' })
  }
  return parts
}

/** 初始空草稿。 */
function emptyDraftParts(): UserContentPart[] {
  return [{ type: 'text', text: '' }]
}

/**
 * 创建有序用户内容草稿。
 * @param options 文案与模型能力检查。
 * @returns 草稿状态与修改命令。
 */
export function useUserContentDraft(options: UserContentDraftOptions): UserContentDraftState {
  const parts = shallowRef<readonly UserContentPart[]>(emptyDraftParts())
  const error = ref('')
  const content = computed<AgentUserContent>(() => normalizeUserContent(parts.value))

  /**
   * 修改指定文本 part 的内容。
   * @param partIndex 文本 part 在列表中的位置。
   * @param text 新的文本内容。
   */
  function updateText(partIndex: number, text: string): void {
    const part = parts.value[partIndex]
    if (part?.type !== 'text') return
    const next = [...parts.value]
    next[partIndex] = { type: 'text', text }
    parts.value = next
  }

  /**
   * 校验并追加图片文件；类型不支持、超出上限或读取失败时整批拒绝并给出文案。
   * @param files 文件选择、粘贴或拖拽得到的文件。
   */
  async function addFiles(files: readonly File[]): Promise<void> {
    error.value = ''
    if (files.length === 0) return
    const copy = options.copy()
    if (!options.canAttach()) {
      error.value = copy.imageUnsupportedModel
      return
    }
    const imageCount = parts.value.filter((part) => part.type === 'image').length
    if (imageCount + files.length > AGENT_MAX_USER_IMAGES) {
      error.value = copy.imageLimitReached
      return
    }
    const accepted: { file: File; mimeType: string }[] = []
    for (const file of files) {
      const mimeType = parseImageMime(file)
      if (mimeType === undefined) {
        error.value = copy.imageUnsupportedType
        return
      }
      accepted.push({ file, mimeType })
    }
    let nextImages: ImageContent[]
    try {
      nextImages = await Promise.all(
        accepted.map(({ file, mimeType }) => readImageFile(file, mimeType)),
      )
    } catch {
      error.value = copy.imageReadFailed
      return
    }
    // 并发追加时再校验一次，保证上限约束与读取结果属于同一次落定。
    const latestImageCount = parts.value.filter((part) => part.type === 'image').length
    if (latestImageCount + nextImages.length > AGENT_MAX_USER_IMAGES) {
      error.value = copy.imageLimitReached
      return
    }
    parts.value = [...parts.value, ...nextImages]
  }

  /**
   * 移除指定位置的图片 part；非图片 part 不受此操作影响。
   * @param partIndex 图片 part 在列表中的位置。
   */
  function removePart(partIndex: number): void {
    if (parts.value[partIndex]?.type !== 'image') return
    error.value = ''
    parts.value = parts.value.filter((_, position) => position !== partIndex)
  }

  /**
   * 用已有内容替换草稿；用于编辑历史消息时恢复完整有序内容。
   * @param content 已保存的用户内容。
   */
  function replace(content: AgentUserContent): void {
    error.value = ''
    parts.value = editableParts(content)
  }

  /** 清空草稿与错误提示。 */
  function clear(): void {
    error.value = ''
    parts.value = emptyDraftParts()
  }

  return { parts, content, error, updateText, addFiles, removePart, replace, clear }
}
