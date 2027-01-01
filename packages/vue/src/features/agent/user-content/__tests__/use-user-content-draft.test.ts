// 用户内容草稿测试：有序 part 是唯一状态，文本编辑与图片增删都保持原始顺序。
import { describe, expect, it } from 'vitest'
import { ref } from 'vue'
import { getAgentCopy } from '../../agent-copy/index.js'
import { useUserContentDraft } from '../impl/use-user-content-draft.js'
import type { UserContentCopy } from '../types.js'

const COPY: UserContentCopy = getAgentCopy('en')
type CopyKey = keyof UserContentCopy

function draft(canAttach = true) {
  const allowed = ref(canAttach)
  return {
    allowed,
    state: useUserContentDraft({ copy: () => COPY, canAttach: () => allowed.value }),
  }
}

describe('useUserContentDraft', () => {
  it('projects ordered text and image operations back to one content list', async () => {
    const { state } = draft()
    state.updateText(0, 'inspect')
    await state.addFiles([new File(['image'], 'chart.png', { type: 'image/png' })])
    state.updateText(0, 'inspect this screenshot')

    expect(state.parts.value).toEqual([
      { type: 'text', text: 'inspect this screenshot' },
      { type: 'image', data: 'aW1hZ2U=', mimeType: 'image/png' },
    ])
    expect(state.content.value).toEqual([
      { type: 'text', text: 'inspect this screenshot' },
      { type: 'image', data: 'aW1hZ2U=', mimeType: 'image/png' },
    ])

    state.removePart(1)
    expect(state.content.value).toEqual([{ type: 'text', text: 'inspect this screenshot' }])
  })

  it('round-trips interleaved content without reordering parts', async () => {
    const { state } = draft()
    state.replace([
      { type: 'text', text: 'first' },
      { type: 'image', data: 'aW1hZ2U=', mimeType: 'image/png' },
      { type: 'text', text: 'last' },
    ])

    expect(state.parts.value).toEqual([
      { type: 'text', text: 'first' },
      { type: 'image', data: 'aW1hZ2U=', mimeType: 'image/png' },
      { type: 'text', text: 'last' },
    ])

    state.updateText(2, 'updated last')
    await state.addFiles([new File(['second'], 'second.png', { type: 'image/png' })])
    expect(state.content.value).toEqual([
      { type: 'text', text: 'first' },
      { type: 'image', data: 'aW1hZ2U=', mimeType: 'image/png' },
      { type: 'text', text: 'updated last' },
      { type: 'image', data: 'c2Vjb25k', mimeType: 'image/png' },
    ])
  })

  it('keeps an empty text input available when replacing image-only content', async () => {
    const { state } = draft()
    state.replace([{ type: 'image', data: 'aW1hZ2U=', mimeType: 'image/png' }])

    expect(state.parts.value).toEqual([
      { type: 'text', text: '' },
      { type: 'image', data: 'aW1hZ2U=', mimeType: 'image/png' },
    ])
    expect(state.content.value).toEqual([
      { type: 'image', data: 'aW1hZ2U=', mimeType: 'image/png' },
    ])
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
    expect(state.content.value).toEqual([])
  })
})
