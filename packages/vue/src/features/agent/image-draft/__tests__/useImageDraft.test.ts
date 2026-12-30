// 图片草稿测试：类型、数量上限、模型能力与读取结果都来自同一份草稿校验。
import { describe, expect, it } from 'vitest'
import { ref } from 'vue'
import { getAgentCopy } from '../../agent-copy/index.js'
import { useImageDraft } from '../impl/useImageDraft.js'
import type { ImageDraftCopy } from '../types.js'

const COPY: ImageDraftCopy = getAgentCopy('en')
type CopyKey = keyof ImageDraftCopy

function draft(canAttach = true) {
  const allowed = ref(canAttach)
  return {
    allowed,
    state: useImageDraft({ copy: () => COPY, canAttach: () => allowed.value }),
  }
}

describe('useImageDraft', () => {
  it('reads a supported image file into an ImageContent block and removes it by index', async () => {
    const { state } = draft()
    await state.addFiles([new File(['image'], 'chart.png', { type: 'image/png' })])
    expect(state.error.value).toBe('')
    expect(state.images.value).toEqual([{ type: 'image', data: 'aW1hZ2U=', mimeType: 'image/png' }])
    state.remove(0)
    expect(state.images.value).toEqual([])
  })

  it.each<[string, File[], boolean, CopyKey]>([
    [
      'model without image input',
      [new File(['x'], 'a.png', { type: 'image/png' })],
      false,
      'imageUnsupportedModel',
    ],
    [
      'unsupported MIME type',
      [new File(['x'], 'a.txt', { type: 'text/plain' })],
      true,
      'imageUnsupportedType',
    ],
    [
      'more than the per-message limit',
      Array.from(
        { length: 5 },
        (_, index) => new File(['x'], `${index}.png`, { type: 'image/png' }),
      ),
      true,
      'imageLimitReached',
    ],
  ])('rejects %s without changing the draft', async (_name, files, canAttach, messageKey) => {
    const { state } = draft(canAttach)
    await state.addFiles(files)
    expect(state.error.value).toBe(COPY[messageKey])
    expect(state.images.value).toEqual([])
  })
})
