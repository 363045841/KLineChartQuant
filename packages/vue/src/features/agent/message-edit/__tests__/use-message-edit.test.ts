// 消息编辑测试：草稿从模型消息恢复文本与图片，提交时作为同一份内容列表回传。
import { describe, expect, it } from 'vitest'
import type { AgentUserContent, EntryId } from '../../agent-contracts.js'
import { getAgentCopy } from '../../agent-copy/index.js'
import { useMessageEdit } from '../impl/use-message-edit.js'

const CONTENT: AgentUserContent = [
  { type: 'text', text: 'describe the chart' },
  { type: 'image', data: 'aGVsbG8=', mimeType: 'image/png' },
]

describe('useMessageEdit', () => {
  it('restores text and image content then submits the edited content list', async () => {
    const saved: Array<{ entryId: EntryId; content: AgentUserContent }> = []
    const edit = useMessageEdit({
      target: () => ({
        entryId: 1 as EntryId,
        content: CONTENT,
      }),
      disabled: () => false,
      action: () => async (entryId, content) => {
        saved.push({ entryId, content })
      },
      failureText: () => 'edit failed',
      canAttachImages: () => true,
      copy: () => getAgentCopy('en'),
    })

    await edit.begin()
    expect(edit.draft.value).toBe('describe the chart')
    expect(edit.images.value).toEqual([CONTENT[1]])
    edit.draft.value = 'updated text'
    await edit.save()

    expect(saved).toEqual([
      { entryId: 1, content: [{ type: 'text', text: 'updated text' }, CONTENT[1]] },
    ])
    expect(() => structuredClone(saved[0]!.content)).not.toThrow()
  })
})
