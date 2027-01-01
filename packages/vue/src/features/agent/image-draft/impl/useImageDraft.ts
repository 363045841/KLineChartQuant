// 用户消息图片草稿：把选中的文件校验并读成 ImageContent，统一维护数量上限与错误反馈。
// ImageContent 是不可变跨边界值，草稿只按整体替换保持响应性，避免深层 Proxy 进入宿主载荷。
import { ref, shallowRef } from 'vue'
import { AGENT_MAX_USER_IMAGES, type ImageContent } from '../../agent-contracts.js'
import { AGENT_IMAGE_MIME_TYPES, type ImageDraftOptions, type ImageDraftState } from '../types.js'

function parseAllowedMime(file: File): string | undefined {
  return AGENT_IMAGE_MIME_TYPES.find((mime) => mime === file.type)
}

/**
 * 读取单个图片文件为 ImageContent。
 * @param file 已通过类型校验的浏览器文件。
 * @returns 带 data URL 中 base64 正文的图片块。
 */
function readImageFile(file: File, mimeType: string): Promise<ImageContent> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('The image file could not be read.'))
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        reject(new Error('The image file did not produce binary data.'))
        return
      }
      const separator = reader.result.indexOf(',')
      if (separator < 0) {
        reject(new Error('The image file did not produce a data URL.'))
        return
      }
      resolve({ type: 'image', data: reader.result.slice(separator + 1), mimeType })
    }
    reader.readAsDataURL(file)
  })
}

/**
 * 创建图片草稿状态。
 * @param options 文案与模型能力检查。
 * @returns 图片草稿状态与修改命令。
 */
export function useImageDraft(options: ImageDraftOptions): ImageDraftState {
  const images = shallowRef<ImageContent[]>([])
  const error = ref('')

  /**
   * 校验并追加文件；类型不支持、超出上限或读取失败时整批拒绝并给出文案。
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
    if (images.value.length + files.length > AGENT_MAX_USER_IMAGES) {
      error.value = copy.imageLimitReached
      return
    }
    const accepted: { file: File; mimeType: string }[] = []
    for (const file of files) {
      const mimeType = parseAllowedMime(file)
      if (mimeType === undefined) {
        error.value = copy.imageUnsupportedType
        return
      }
      accepted.push({ file, mimeType })
    }
    let next: ImageContent[]
    try {
      next = await Promise.all(accepted.map(({ file, mimeType }) => readImageFile(file, mimeType)))
    } catch {
      error.value = copy.imageReadFailed
      return
    }
    if (images.value.length + next.length > AGENT_MAX_USER_IMAGES) {
      error.value = copy.imageLimitReached
      return
    }
    images.value = [...images.value, ...next]
  }

  /**
   * 移除指定位置的图片。
   * @param index 图片在草稿中的位置。
   */
  function remove(index: number): void {
    error.value = ''
    images.value = images.value.filter((_, position) => position !== index)
  }

  /**
   * 用已有内容替换草稿；用于编辑历史消息时载入原图片。
   * @param next 已校验的图片列表。
   */
  function replace(next: readonly ImageContent[]): void {
    error.value = ''
    images.value = next.map((image) => ({ ...image }))
  }

  /** 清空草稿与错误提示。 */
  function clear(): void {
    images.value = []
    error.value = ''
  }

  return { images, error, addFiles, remove, replace, clear }
}
