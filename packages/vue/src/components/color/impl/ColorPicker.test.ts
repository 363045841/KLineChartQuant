/** 取色器浮层：点击打开、点外/Esc 关闭、Esc 归还焦点，关闭后可再次打开。 */
import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import ColorPicker from './ColorPicker.vue'

const wrappers: Array<{ unmount(): void }> = []

/** 挂载真实取色器并把面板挂到 body。 */
function mountPicker() {
  const wrapper = mount(ColorPicker, {
    attachTo: document.body,
    props: { modelValue: '#ff0000', label: '颜色' },
  })
  wrappers.push(wrapper)
  return wrapper
}

/** 取当前面板；面板常驻 DOM，关闭时由定位样式隐藏。 */
function panel(): HTMLElement {
  const element = document.body.querySelector<HTMLElement>('.color-picker__panel')
  if (!element) throw new Error('缺少取色面板')
  return element
}

afterEach(() => {
  for (const wrapper of wrappers.splice(0)) wrapper.unmount()
  document.body.replaceChildren()
})

describe('ColorPicker 浮层', () => {
  it('点击打开、点外关闭', async () => {
    const wrapper = mountPicker()
    const trigger = wrapper.get<HTMLButtonElement>('.color-picker__trigger')

    await trigger.trigger('click')
    await vi.waitFor(() => expect(panel().style.display).not.toBe('none'))

    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    await vi.waitFor(() => expect(panel().style.display).toBe('none'))
  })

  it('Esc 关闭并归还焦点，关闭后可再次打开', async () => {
    const wrapper = mountPicker()
    const trigger = wrapper.get<HTMLButtonElement>('.color-picker__trigger')

    await trigger.trigger('click')
    await vi.waitFor(() => expect(panel().style.display).not.toBe('none'))

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await vi.waitFor(() => expect(panel().style.display).toBe('none'))
    expect(document.activeElement).toBe(trigger.element)

    await trigger.trigger('click')
    await vi.waitFor(() => expect(panel().style.display).not.toBe('none'))
  })

  it('选择常用 Token 时保留主题引用，供主题切换后继续解析', async () => {
    const wrapper = mountPicker()
    await wrapper.get<HTMLButtonElement>('.color-picker__trigger').trigger('click')
    await vi.waitFor(() => expect(panel().style.display).not.toBe('none'))

    const swatch = panel().querySelector<HTMLButtonElement>('.color-picker__swatch')
    if (!swatch) throw new Error('缺少常用色块')
    swatch.click()

    await vi.waitFor(() =>
      expect(wrapper.emitted('update:modelValue')).toEqual([['@token:ui.background']]),
    )
  })

  it('输入 CSS 功能色时按边界规范成 hex 写出', async () => {
    const wrapper = mountPicker()
    await wrapper.get<HTMLButtonElement>('.color-picker__trigger').trigger('click')
    await vi.waitFor(() => expect(panel().style.display).not.toBe('none'))

    const input = panel().querySelector<HTMLInputElement>('.color-picker__entry input')
    if (!input) throw new Error('缺少颜色输入框')
    input.value = 'rgb(0, 0, 0)'
    input.dispatchEvent(new Event('input', { bubbles: true }))
    input.dispatchEvent(new Event('change', { bubbles: true }))

    await vi.waitFor(() =>
      expect(wrapper.emitted('update:modelValue')).toEqual([['#000000']]),
    )
  })
})
