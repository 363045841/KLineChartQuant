// 用户条目测试：按有序 part 展示内容，编辑态始终可添加图片。
import { flushPromises, mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import type { ConversationId, EntryId, EntryRecord } from '../../agent-contracts.js'
import AgentUserEntry from '../AgentUserEntry.vue'

const CONTENT = [
  { type: 'text' as const, text: 'first line' },
  { type: 'image' as const, data: 'aW1hZ2U=', mimeType: 'image/png' },
  { type: 'text' as const, text: 'last line' },
]

function entryOf(content: EntryRecord['model']): EntryRecord {
  return {
    id: 1 as EntryId,
    conversationId: 1 as ConversationId,
    kind: 'kq.user',
    model: content,
  }
}

describe('AgentUserEntry', () => {
  it('renders text and image parts in their original order', () => {
    const entry = entryOf([{ role: 'user', content: CONTENT, timestamp: 1 }])
    const wrapper = mount(AgentUserEntry, {
      props: {
        entry,
        locale: 'en',
        actionsDisabled: false,
        canAttachImages: true,
      },
    })

    const groups = wrapper.findAll('.agent-user-content > *')
    expect(groups.map((group) => group.classes()[0])).toEqual([
      'agent-user-content__text',
      'agent-user-content__images',
      'agent-user-content__text',
    ])
    expect(wrapper.text()).toContain('first line')
    expect(wrapper.text()).toContain('last line')
  })

  it('offers an image picker while editing text-only content', async () => {
    const entry = entryOf([{ role: 'user', content: 'plain text', timestamp: 1 }])
    const editAction = vi.fn(async () => undefined)
    const wrapper = mount(AgentUserEntry, {
      props: {
        entry,
        locale: 'en',
        actionsDisabled: false,
        canAttachImages: true,
        editAction,
      },
    })

    await wrapper.get('button[aria-label="Edit message"]').trigger('click')
    await flushPromises()

    const picker = wrapper.get('button[aria-label="Add image"]')
    expect(picker.attributes('disabled')).toBeUndefined()
    const input = wrapper.get('input[type="file"]')
    const file = new File(['image'], 'chart.png', { type: 'image/png' })
    Object.defineProperty(input.element, 'files', { value: [file], configurable: true })
    await input.trigger('change')
    await vi.waitFor(() => expect(wrapper.findAll('.agent-user-content__image')).toHaveLength(1))

    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(editAction).toHaveBeenCalledWith(1, [
      { type: 'text', text: 'plain text' },
      { type: 'image', data: 'aW1hZ2U=', mimeType: 'image/png' },
    ])
  })
})
