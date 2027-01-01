// 胶囊按钮原语测试：原生按钮语义、共享胶囊样式类与交互状态。
import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import BaseChipButton from './BaseChipButton.vue'

const TONES = ['neutral', 'success', 'warning', 'danger', 'accent'] as const

describe('BaseChipButton', () => {
  it.each(TONES)('applies the %s chip tone class', (tone) => {
    const wrapper = mount(BaseChipButton, { props: { tone }, slots: { default: tone } })
    expect(wrapper.classes()).toContain('base-chip')
    expect(wrapper.classes()).toContain('base-chip-button')
    expect(wrapper.classes()).toContain('base-inset-surface')
    expect(wrapper.classes()).toContain(`base-chip--${tone}`)
  })

  it.each([
    { iconOnly: true, expected: 'base-chip--icon-only' },
    { mono: true, expected: 'base-chip--mono' },
  ])('applies modifier class for $expected', (props) => {
    const wrapper = mount(BaseChipButton, {
      props: { iconOnly: props.iconOnly ?? false, mono: props.mono ?? false },
    })
    expect(wrapper.classes()).toContain(props.expected)
  })

  it('renders a native button, forwards attrs and click, and respects disabled', async () => {
    const onClick = vi.fn()
    const wrapper = mount(BaseChipButton, {
      props: { disabled: false, type: 'submit' },
      attrs: { 'aria-label': '启用', onClick },
      slots: { default: '启用' },
    })
    const button = wrapper.get('button')
    expect(button.attributes('type')).toBe('submit')
    expect(button.attributes('aria-label')).toBe('启用')
    expect(button.text()).toBe('启用')
    await button.trigger('click')
    expect(onClick).toHaveBeenCalledOnce()

    await wrapper.setProps({ disabled: true })
    expect(button.attributes('disabled')).toBeDefined()
  })
})
