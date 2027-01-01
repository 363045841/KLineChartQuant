// 图片文件边界：校验 MIME 类型并把浏览器文件读成 base64 图片 part。
import type { ImageContent } from '../../agent-contracts.js'
import { AGENT_IMAGE_MIME_TYPES } from '../types.js'

/**
 * 读取文件 MIME 并匹配受支持的图片类型。
 * @param file 用户选择的文件。
 * @returns 受支持的 MIME 类型；不支持时返回 undefined。
 */
export function parseImageMime(file: File): string | undefined {
  return AGENT_IMAGE_MIME_TYPES.find((mime) => mime === file.type)
}

/**
 * 读取单个图片文件为 ImageContent。
 * @param file 已通过类型校验的浏览器文件。
 * @returns 带 base64 正文的图片 part。
 */
export function readImageFile(file: File, mimeType: string): Promise<ImageContent> {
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
