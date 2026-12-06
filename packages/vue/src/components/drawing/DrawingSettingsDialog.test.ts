/** 验证图元设置弹窗完全由 schema 驱动：标签页、字段与 patch 都来自 Core 声明。 */
import type { DrawingObject } from '@363045841yyt/klinechart-core/controllers'
import { mount } from '@vue/test-utils'
import { createDrawingObject } from '@vue-src/__tests__/_drawingFixture.js'
import SettingsSelect from '@vue-src/components/settings/impl/SettingsSelect.vue'
import { expect, it } from 'vitest'
import { nextTick } from 'vue'
import DrawingSettingsDialog from './DrawingSettingsDialog.vue'

/** 打开指定页签；外层弹窗用 stub 避开 Teleport。 */
async function mountDialog(drawing: DrawingObject, tab: string) {
  const wrapper = mount(DrawingSettingsDialog, {
    props: { show: true, drawings: [drawing] },
    global: {
      stubs: {
        BaseModal: {
          props: ['open'],
          template:
            '<section v-if="open"><slot name="tabs" /><slot /><slot name="footer-start" /><slot name="footer-end" /></section>',
        },
      },
    },
  })
  const target = wrapper.findAll('[role="tab"]').find((item) => item.text() === tab)
  if (!target) throw new Error(`Missing tab ${tab}`)
  await target.trigger('click')
  return wrapper
}

it('确定与取消只发出生命周期事件，不直接提交设置', async () => {
  const wrapper = await mountDialog(createDrawingObject('line'), '样式')
  try {
    const button = (label: string) =>
      wrapper.findAll('button').find((item) => item.text() === label)!
    await button('取消').trigger('click')
    expect(wrapper.emitted('cancel')).toHaveLength(1)
    expect(wrapper.emitted('preview')).toBeUndefined()
    await button('确定').trigger('click')
    expect(wrapper.emitted('confirm')).toHaveLength(1)
  } finally {
    wrapper.unmount()
  }
})

it('样式字段按 schema 渲染，并以 path patch 提交', async () => {
  const wrapper = await mountDialog(createDrawingObject('line'), '样式')
  try {
    const width = wrapper.get('input[aria-label="线宽"]')
    ;(width.element as HTMLInputElement).value = '3'
    await width.trigger('change')
    expect(wrapper.emitted('preview')).toEqual([[{ 'style.strokeWidth': 3 }]])
  } finally {
    wrapper.unmount()
  }
})

it('参数页渲染 codec 声明的布尔字段', async () => {
  const drawing: DrawingObject = {
    ...createDrawingObject('range'),
    kind: 'date-price-range',
    params: { showPrice: true, showDate: true },
  }
  const wrapper = await mountDialog(drawing, '参数')
  try {
    const checkbox = wrapper.get('input[type="checkbox"][aria-label="显示价格"]')
    ;(checkbox.element as HTMLInputElement).checked = false
    await checkbox.trigger('change')
    expect(wrapper.emitted('preview')).toEqual([[{ 'params.showPrice': false }]])
  } finally {
    wrapper.unmount()
  }
})

it('文本页按命名目标编辑并提交完整 labels 映射', async () => {
  const drawing: DrawingObject = {
    ...createDrawingObject('range'),
    kind: 'rectangle',
    labels: {
      top: { text: 'Resistance', position: 'start' },
      inside: { text: 'Price range', position: 'center' },
    },
  }
  const wrapper = await mountDialog(drawing, '文本')
  try {
    expect(wrapper.find('select').exists()).toBe(false)
    const target = wrapper.findAllComponents(SettingsSelect)[0]!
    expect(target.props('value')).toBe('top')
    const field = wrapper.get('textarea')
    expect((field.element as HTMLTextAreaElement).value).toBe('Resistance')
    target.vm.$emit('update', 'inside')
    await nextTick()
    await field.setValue('Tight consolidation')
    expect(wrapper.emitted('preview')?.at(-1)).toEqual([
      {
        labels: {
          top: { text: 'Resistance', position: 'start' },
          inside: { text: 'Tight consolidation', position: 'center' },
        },
      },
    ])
  } finally {
    wrapper.unmount()
  }
})
