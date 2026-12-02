/** 多行输入的光标插入：保留选区替换语义，并把光标放到插入内容之后。 */
import { mount } from '@vue/test-utils'
import { expect, it } from 'vitest'
import { nextTick } from 'vue'
import BaseTextarea from '../BaseTextarea.vue'

it('inserts at the caret and keeps the caret after the inserted text', async () => {
  const wrapper = mount(BaseTextarea, { props: { modelValue: 'ab' } })
  const element = wrapper.get('textarea').element as HTMLTextAreaElement
  element.focus()
  element.setSelectionRange(1, 1)

  wrapper.vm.insertAtCursor('{{ticker}}')
  await nextTick()

  expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual(['a{{ticker}}b'])
  expect(element.selectionStart).toBe('a{{ticker}}'.length)
  expect(element.selectionEnd).toBe('a{{ticker}}'.length)
})
