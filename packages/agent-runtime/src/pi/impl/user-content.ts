// 用户消息内容边界：校验 part 结构、模型图片能力，并在入库前按模型限制完成图片适配。
import { AGENT_RUNTIME_ERROR_CODES } from '@363045841yyt/klinechart-core'
import type { Api, ImageContent, Model, TextContent } from '@earendil-works/pi-ai'
import { fitImages } from '@earendil-works/pi-durable/images/fit'
import { type ImageProcessor, imageLimits } from '@earendil-works/pi-durable/tools'
import { AgentRuntimeError } from '../../contracts/errors.js'
import { AGENT_MAX_USER_IMAGES, type AgentUserContent } from '../../contracts/ui.js'

/** 判定未知值是否为普通对象。 */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** 构造内容边界错误；所有非法输入都在这里显式失败。 */
function invalid(message: string): AgentRuntimeError {
  return new AgentRuntimeError(AGENT_RUNTIME_ERROR_CODES.INVALID_PAYLOAD, message)
}

/**
 * 校验并归一用户提交的内容 part。
 * 文本去除首尾空白并丢弃空文本；图片必须是带 data 与 mimeType 的块，数量不超过统一上限。
 * @param content 页面或官方输入提供的原始内容。
 * @returns 可进入模型消息的有序 part 列表。
 */
function parseUserContent(content: unknown): AgentUserContent {
  if (!Array.isArray(content)) {
    throw invalid('The user message content must be a list of content parts.')
  }
  if (content.length === 0) throw invalid('The user message content is empty.')
  const parts: (TextContent | ImageContent)[] = []
  let imageCount = 0
  for (const part of content) {
    if (!isRecord(part)) throw invalid('The user message contains an invalid content part.')
    if (part.type === 'text') {
      if (typeof part.text !== 'string') {
        throw invalid('A text content part must contain a text string.')
      }
      const text = part.text.trim()
      if (text) parts.push({ type: 'text', text })
      continue
    }
    if (part.type === 'image') {
      if (typeof part.data !== 'string' || part.data.length === 0) {
        throw invalid('An image content part must contain base64 data.')
      }
      if (typeof part.mimeType !== 'string' || part.mimeType.length === 0) {
        throw invalid('An image content part must contain a MIME type.')
      }
      imageCount += 1
      if (imageCount > AGENT_MAX_USER_IMAGES) {
        throw new AgentRuntimeError(
          AGENT_RUNTIME_ERROR_CODES.PAYLOAD_TOO_LARGE,
          `A user message can contain at most ${AGENT_MAX_USER_IMAGES} images.`,
        )
      }
      parts.push({ type: 'image', data: part.data, mimeType: part.mimeType })
      continue
    }
    throw invalid('The user message contains an unsupported content part.')
  }
  if (parts.length === 0) throw invalid('The user message content is empty.')
  return parts
}

/**
 * 按目标模型限制校验并适配用户内容；图片在写入会话前完成缩放、转码与校验。
 * @param content 页面或历史条目提供的用户内容。
 * @param model 本次运行所用模型及其图片限制和输入模态。
 * @param processor 宿主环境提供的图片处理器。
 * @returns 可直接写入 Pi 用户消息的内容 part 列表。
 */
export async function prepareUserContent(
  content: unknown,
  model: Model<Api>,
  processor: ImageProcessor,
): Promise<AgentUserContent> {
  const parts = parseUserContent(content)
  const imageCount = parts.filter((part) => part.type === 'image').length
  if (imageCount === 0) return parts
  if (!model.input.includes('image')) {
    throw new AgentRuntimeError(
      AGENT_RUNTIME_ERROR_CODES.INVALID_PAYLOAD,
      'The selected model does not support image input.',
      {
        recommendedAction:
          'Select a model that accepts image input or declare its image capability.',
      },
    )
  }
  const fitted = await fitImages(parts, imageLimits(model), processor)
  if (fitted.kind === 'unchanged') return parts
  const retainedImages = fitted.content.filter((part) => part.type === 'image').length
  if (retainedImages !== imageCount) {
    throw invalid(
      `One or more images could not be prepared for the selected model. ${fitted.notes.join(' ')}`,
    )
  }
  // 缩放或转码说明随消息进入模型上下文，界面也会展示这段说明。
  return fitted.notes.length === 0
    ? fitted.content
    : [...fitted.content, { type: 'text', text: fitted.notes.join('\n') }]
}
