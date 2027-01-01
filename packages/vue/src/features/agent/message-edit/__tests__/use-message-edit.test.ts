// 消息编辑测试：草稿从模型消息恢复有序内容，提交时按原 part 顺序回传。
import { describe, expect, it } from 'vitest'
import type { AgentUserContent, EntryId } from '../../agent-contracts.js'
import { getAgentCopy } from '../../agent-copy/index.js'
import { useMessageEdit } from '../impl/use-message-edit.js'

const CONTENT: AgentUserContent = [
  { type: 'text', text: 'describe the chart' },
  { type: 'image', data: 'aGVsbG8=', mimeType: 'image/png' },
  { type: 'text', text: 'focus on volume' },
]

describe('useMessageEdit', () => {
  it('restores ordered content and submits text edits in place', async () => {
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
    expect(edit.parts.value).toEqual(CONTENT)
    expect(edit.error.value).toBe('')
    edit.updateText(2, 'focus on price')
    await edit.save()

    expect(saved).toEqual([
      {
        entryId: 1,
        content: [
          { type: 'text', text: 'describe the chart' },
          { type: 'image', data: 'aGVsbG8=', mimeType: 'image/png' },
          { type: 'text', text: 'focus on price' },
        ],
      },
    ])
    expect(() => structuredClone(saved[0]!.content)).not.toThrow()
  })
})
