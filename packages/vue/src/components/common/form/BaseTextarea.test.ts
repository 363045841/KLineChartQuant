/** BaseTextarea：输入同步、JS 自动增高回退与光标插入。 */
import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import BaseTextarea from './BaseTextarea.vue'

const platform = vi.hoisted(() => ({ fieldSizing: true }))

vi.mock('@vue-src/composables/overlay/platform.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@vue-src/composables/overlay/platform.js')>()),
  supportsFieldSizing: () => platform.fieldSizing,
}))

/** 切换 field-sizing 能力，隔离各用例对自动增高路径的选择。 */
function mockFieldSizing(supported: boolean) {
  platform.fieldSizing = supported
}

describe('BaseTextarea', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('默认在 change 时提交，输入中间态不写入模型', async () => {
    mockFieldSizing(true)
    const wrapper = mount(BaseTextarea, {
      props: { modelValue: 'a' },
    })
    const textarea = wrapper.get('textarea')
    ;(textarea.element as HTMLTextAreaElement).value = 'abc'

    await textarea.trigger('input')
    expect(wrapper.emitted('update:modelValue')).toBeUndefined()

    await textarea.trigger('change')
    expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual(['abc'])
    wrapper.unmount()
  })

  it('live 在 input 时同步', async () => {
    mockFieldSizing(true)
    const wrapper = mount(BaseTextarea, {
      props: { modelValue: 'a', live: true },
    })
    const textarea = wrapper.get('textarea')
    ;(textarea.element as HTMLTextAreaElement).value = 'abc'

    await textarea.trigger('input')
    expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual(['abc'])
    wrapper.unmount()
  })

  it('不支持 field-sizing 时按 scrollHeight 自增高', async () => {
    mockFieldSizing(false)
    const wrapper = mount(BaseTextarea, { props: { modelValue: '' }, attachTo: document.body })
    const element = wrapper.get('textarea').element as HTMLTextAreaElement
    Object.defineProperty(element, 'scrollHeight', { configurable: true, get: () => 96 })
    await wrapper.setProps({ modelValue: 'a\nb\nc\nd' })
    await nextTick()
    await nextTick()
    expect(element.style.height).toBe('96px')
    wrapper.unmount()
  })

  it('在光标处插入并保留选区替换语义', async () => {
    mockFieldSizing(true)
    const wrapper = mount(BaseTextarea, { props: { modelValue: 'ab' } })
    const element = wrapper.get('textarea').element as HTMLTextAreaElement
    element.focus()
    element.setSelectionRange(1, 1)

    wrapper.vm.insertAtCursor('{{ticker}}')
    await nextTick()

    expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual(['a{{ticker}}b'])
    expect(element.selectionStart).toBe('a{{ticker}}'.length)
    expect(element.selectionEnd).toBe('a{{ticker}}'.length)
    wrapper.unmount()
  })
})
