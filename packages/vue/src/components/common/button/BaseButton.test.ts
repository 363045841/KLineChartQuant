/** ReUI 风格按钮原语测试：变体、尺寸、原生属性透传与 Toggle 按压语义。 */
import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import BaseButton from './BaseButton.vue'
import BaseToggle from './BaseToggle.vue'

const BUTTON_VARIANTS = [
  'default',
  'secondary',
  'outline',
  'ghost',
  'destructive',
  'link',
  'link-danger',
  'toggle',
  'toggle-outline',
] as const
const BUTTON_SIZES = [
  'default',
  'chip',
  'xs',
  'sm',
  'lg',
  'inline',
  'icon',
  'icon-compact',
  'icon-xs',
  'icon-sm',
  'icon-lg',
] as const
const TOGGLE_VARIANTS = ['default', 'outline'] as const
const TOGGLE_SIZES = ['default', 'chip', 'sm', 'icon-xs', 'icon-sm', 'icon', 'icon-lg'] as const

describe('BaseButton', () => {
  it.each(BUTTON_VARIANTS)('applies the %s variant class', (variant) => {
    const wrapper = mount(BaseButton, { props: { variant } })
    expect(wrapper.classes()).toContain(`base-button--variant-${variant}`)
  })

  it.each(BUTTON_SIZES)('applies the %s size class', (size) => {
    const wrapper = mount(BaseButton, { props: { size } })
    expect(wrapper.classes()).toContain(`base-button--size-${size}`)
  })

  it('defaults to a button type and forwards native attributes and clicks', async () => {
    const onClick = vi.fn()
    const wrapper = mount(BaseButton, {
      props: { disabled: false },
      attrs: { 'aria-label': '确认', 'data-testid': 'confirm', onClick },
      slots: { default: '确认' },
    })
    const button = wrapper.get('button')
    expect(button.attributes('type')).toBe('button')
    expect(button.attributes('aria-label')).toBe('确认')
    expect(button.attributes('data-testid')).toBe('confirm')
    expect(button.text()).toBe('确认')
    await button.trigger('click')
    expect(onClick).toHaveBeenCalledOnce()
  })

  it('renders submit type and disabled state without swallowing attributes', () => {
    const wrapper = mount(BaseButton, {
      props: { type: 'submit', disabled: true },
    })
    expect(wrapper.get('button').attributes('type')).toBe('submit')
    expect(wrapper.get('button').attributes('disabled')).toBeDefined()
  })
})

describe('BaseToggle', () => {
  it.each(TOGGLE_VARIANTS)('applies the %s variant class', (variant) => {
    const wrapper = mount(BaseToggle, { props: { variant } })
    expect(wrapper.classes()).toContain(`base-toggle--variant-${variant}`)
  })

  it.each(TOGGLE_SIZES)('applies the %s size class', (size) => {
    const wrapper = mount(BaseToggle, { props: { size } })
    expect(wrapper.classes()).toContain(`base-toggle--size-${size}`)
  })

  it('exposes pressed and disabled state through native button attributes', () => {
    const wrapper = mount(BaseToggle, {
      attrs: { 'aria-pressed': 'true', 'aria-label': '加粗' },
      props: { disabled: true },
    })
    const button = wrapper.get('button')
    expect(button.attributes('type')).toBe('button')
    expect(button.attributes('aria-pressed')).toBe('true')
    expect(button.attributes('aria-label')).toBe('加粗')
    expect(button.attributes('disabled')).toBeDefined()
  })
})
