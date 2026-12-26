/** 共享分段单选控件：按钮组语义、选中态与禁用态由同一个模型驱动。 */
import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import BaseSegmentedControl from './BaseSegmentedControl.vue'

const OPTIONS = [
  { value: 'light', label: '浅色' },
  { value: 'dark', label: '深色' },
] as const

describe('BaseSegmentedControl', () => {
  it('marks the current option and emits the selected value', async () => {
    const wrapper = mount(BaseSegmentedControl, {
      props: { modelValue: 'light', options: OPTIONS, 'onUpdate:modelValue': () => {} },
    })
    const buttons = wrapper.findAll('button')
    expect(buttons.map((button) => button.attributes('aria-pressed'))).toEqual(['true', 'false'])

    await buttons[1]!.trigger('click')
    expect(wrapper.emitted('update:modelValue')?.[0]).toEqual(['dark'])
  })

  it('disables every option through the shared disabled state', () => {
    const wrapper = mount(BaseSegmentedControl, {
      props: {
        modelValue: 'light',
        options: OPTIONS,
        disabled: true,
        'onUpdate:modelValue': () => {},
      },
    })
    expect(
      wrapper.findAll('button').every((button) => button.attributes('disabled') !== undefined),
    ).toBe(true)
  })
})
