/** BaseInput：默认 change 提交、live 输入同步与未提交输入回滚。 */
import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import BaseInput from './BaseInput.vue'

describe('BaseInput', () => {
  it('默认在 change 时提交，输入中间态不写入模型', async () => {
    const wrapper = mount(BaseInput, { props: { modelValue: 'a' } })
    const input = wrapper.get('input')
    ;(input.element as HTMLInputElement).value = 'abc'

    await input.trigger('input')
    expect(wrapper.emitted('update:modelValue')).toBeUndefined()

    await input.trigger('change')
    expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual(['abc'])
    wrapper.unmount()
  })

  it('live 在 input 时同步', async () => {
    const wrapper = mount(BaseInput, { props: { modelValue: 'a', live: true } })
    const input = wrapper.get('input')
    ;(input.element as HTMLInputElement).value = 'abc'

    await input.trigger('input')
    expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual(['abc'])
    wrapper.unmount()
  })

  it('reset 撤销未提交的输入', () => {
    const wrapper = mount(BaseInput, { props: { modelValue: 'a' } })
    const input = wrapper.get('input').element as HTMLInputElement
    input.value = 'abc'

    wrapper.vm.reset()
    expect(input.value).toBe('a')
    wrapper.unmount()
  })
})
