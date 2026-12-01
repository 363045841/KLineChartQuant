/** 日期时间输入：分段输入只在 change 时提交，中间值不进入模型。 */
import { mount } from '@vue/test-utils'
import { expect, it } from 'vitest'
import BaseDateTimeInput from './BaseDateTimeInput.vue'

it('does not commit intermediate segments before change', async () => {
  const wrapper = mount(BaseDateTimeInput, { props: { modelValue: '', min: '2026-01-01T00:00' } })
  try {
    const input = wrapper.get<HTMLInputElement>('input')
    expect(input.attributes('type')).toBe('datetime-local')
    expect(input.attributes('min')).toBe('2026-01-01T00:00')

    input.element.value = '0002-04-11T00:00'
    await input.trigger('input')
    expect(wrapper.emitted('update:modelValue')).toBeUndefined()

    input.element.value = '2027-04-11T00:00'
    await input.trigger('change')
    expect(wrapper.emitted('update:modelValue')).toEqual([['2027-04-11T00:00']])
  } finally {
    wrapper.unmount()
  }
})
