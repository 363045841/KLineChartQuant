/** 弹窗动作条：按左右槽位分组渲染，未提供的槽位不产生空容器。 */
import { mount } from '@vue/test-utils'
import { expect, it } from 'vitest'
import { h } from 'vue'
import ModalActions from './ModalActions.vue'

it.each([
  {
    name: '同时提供左右动作',
    slots: {
      start: () => h('button', 'Reset'),
      end: () => h('button', 'Confirm'),
    },
    groups: 2,
    start: 'Reset',
    end: 'Confirm',
  },
  {
    name: '只提供右侧动作',
    slots: {
      end: () => h('button', 'Confirm'),
    },
    groups: 1,
    start: null,
    end: 'Confirm',
  },
])('groups actions: $name', ({ slots, groups, start, end }) => {
  const wrapper = mount(ModalActions, { slots })
  expect(wrapper.findAll('.modal-actions__group')).toHaveLength(groups)
  expect(wrapper.find('.modal-actions__group:not(.modal-actions__group--end)').exists()).toBe(
    start !== null,
  )
  expect(wrapper.text()).toContain(end)
  if (start !== null) expect(wrapper.find('.modal-actions__group').text()).toBe(start)
  wrapper.unmount()
})
