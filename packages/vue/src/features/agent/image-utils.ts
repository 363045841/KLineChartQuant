// 图片块的预览地址：把已校验的 base64 ImageContent 转成浏览器可展示的 data URL。
import type { ImageContent } from './agent-contracts.js'

/**
 * 生成图片块的预览地址。
 * @param image 已校验的图片内容。
 * @returns 可直接用于 img src 的 data URL。
 */
export function imageContentUrl(image: ImageContent): string {
  return `data:${image.mimeType};base64,${image.data}`
}
