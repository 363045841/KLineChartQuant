/** 共享复选框：原生 checkbox 提供状态、键盘与禁用语义，模型保持单一来源。 */
import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import BaseCheckbox from './BaseCheckbox.vue'

describe('BaseCheckbox', () => {
  it.each([false, true])('reflects modelValue=%s on the native input', (modelValue) => {
    const wrapper = mount(BaseCheckbox, {
      props: { modelValue, 'onUpdate:modelValue': () => {} },
      slots: { default: '显示网格' },
    })
    expect(wrapper.get<HTMLInputElement>('input').element.checked).toBe(modelValue)
    expect(wrapper.text()).toContain('显示网格')
  })

  it('emits the next value from the native input', async () => {
    const wrapper = mount(BaseCheckbox, {
      props: { modelValue: false, 'onUpdate:modelValue': () => {} },
      slots: { default: '显示网格' },
    })
    await wrapper.get('input').setValue(true)
    expect(wrapper.emitted('update:modelValue')?.[0]).toEqual([true])
  })

  it('applies disabled and indeterminate to the native input', () => {
    const wrapper = mount(BaseCheckbox, {
      props: {
        modelValue: false,
        disabled: true,
        indeterminate: true,
        'onUpdate:modelValue': () => {},
      },
    })
    const input = wrapper.get<HTMLInputElement>('input').element
    expect(input.disabled).toBe(true)
    expect(input.indeterminate).toBe(true)
  })
})
