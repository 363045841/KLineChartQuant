/** 验证图元设置弹窗完全由 schema 驱动：标签页、字段与 patch 都来自 Core 声明。 */
import type { DrawingObject } from '@363045841yyt/klinechart-core/controllers'
import { readDrawingSettings, requireDrawingType } from '@363045841yyt/klinechart-core/engine/drawing'
import { mount } from '@vue/test-utils'
import { createDrawingObject } from '@vue-src/__tests__/_drawingFixture.js'
import SettingsSelect from '@vue-src/components/settings/impl/SettingsSelect.vue'
import { createMemoryNavigationHistory } from '@vue-src/features/navigation/__tests__/memoryHistory.js'
import { createNavigationService } from '@vue-src/features/navigation/impl/createNavigationService.js'
import { NAVIGATION_SERVICE } from '@vue-src/features/navigation/index.js'
import { expect, it, onTestFinished } from 'vitest'
import { nextTick } from 'vue'
import DrawingSettingsDialog from './DrawingSettingsDialog.vue'

/** 打开指定 Navigator 页面；外层弹窗用 stub 避开 Teleport。 */
async function mountDialog(drawing: DrawingObject, tab: string) {
  const history = createMemoryNavigationHistory()
  const runtime = createNavigationService(history.port)
  runtime.service.push({ kind: 'drawingSettings', drawingId: drawing.id })
  const wrapper = mount(DrawingSettingsDialog, {
    props: { show: true, drawings: [drawing], reading: readDrawingSettings([drawing]) },
    global: {
      stubs: {
        BaseModal: {
          props: ['open'],
          template: '<section v-if="open"><slot /></section>',
        },
      },
      provide: { [NAVIGATION_SERVICE]: runtime.service },
    },
  })
  onTestFinished(() => {
    wrapper.unmount()
    runtime.dispose()
  })
  const target = wrapper.findAll('.navigator-item').find((item) => item.text() === tab)
  if (!target) throw new Error(`Missing navigator page ${tab}`)
  await target.trigger('click')
  await nextTick()
  return wrapper
}

it('即时应用字段修改且不再提供取消与确定动作', async () => {
  const wrapper = await mountDialog(createDrawingObject('line'), '样式')
  try {
    const labels = wrapper.findAll('button').map((item) => item.text())
    expect(labels).not.toContain('取消')
    expect(labels).not.toContain('确定')
    const width = wrapper.get('input[aria-label="线宽"]')
    ;(width.element as HTMLInputElement).value = '3'
    await width.trigger('change')
    expect(wrapper.emitted('apply')).toEqual([[{ 'style.strokeWidth': 3 }]])
  } finally {
    wrapper.unmount()
  }
})

it('字号输入显示文本样式的默认值', async () => {
  const style = {
    ...requireDrawingType('trend-line').styleSpec().defaults(),
    stroke: '#2962ff',
  }
  const wrapper = await mountDialog({ ...createDrawingObject('line'), style }, '文本')
  try {
    const fontSize = wrapper.get('input[aria-label="字号"]')
    expect((fontSize.element as HTMLInputElement).value).toBe('12')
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
    expect(wrapper.emitted('apply')).toEqual([[{ 'style.strokeWidth': 3 }]])
  } finally {
    wrapper.unmount()
  }
})

it('回撤参数页渲染预设，点击后一次发出档位与方向 patch', async () => {
  const drawing: DrawingObject = {
    ...createDrawingObject('fib'),
    kind: 'fib-retracement',
    params: requireDrawingType('fib-retracement').params.defaults(),
  }
  const wrapper = await mountDialog(drawing, '参数')
  try {
    const classic = wrapper.findAll('button').find((item) => item.text() === '经典')
    expect(classic?.attributes('aria-pressed')).toBe('true')
    const preset = wrapper.findAll('button').find((item) => item.text() === '扩展')
    expect(preset).toBeDefined()
    await preset!.trigger('click')
    const patch = wrapper.emitted('apply')?.at(-1)?.[0] as Record<string, unknown>
    expect(patch['params.reverse']).toBe(true)
    expect(Array.isArray(patch['params.levels'])).toBe(true)
  } finally {
    wrapper.unmount()
  }
})

it('Fib 档位用两列网格且不提供标签输入，江恩保留标签行', async () => {
  const fib: DrawingObject = {
    ...createDrawingObject('fib'),
    kind: 'fib-retracement',
    params: requireDrawingType('fib-retracement').params.defaults(),
  }
  const fibDialog = await mountDialog(fib, '参数')
  try {
    expect(fibDialog.find('.level-list--cells').exists()).toBe(true)
    expect(fibDialog.find('input[aria-label="档位 1 标签"]').exists()).toBe(false)
    expect(fibDialog.find('input[aria-label="档位 1 比例"]').exists()).toBe(true)
  } finally {
    fibDialog.unmount()
  }

  const gann: DrawingObject = {
    ...createDrawingObject('gann'),
    kind: 'gann-box',
    params: requireDrawingType('gann-box').params.defaults(),
  }
  const gannDialog = await mountDialog(gann, '参数')
  try {
    expect(gannDialog.find('.level-list--rows').exists()).toBe(true)
    expect(gannDialog.find('input[aria-label="档位 1 标签"]').exists()).toBe(true)
  } finally {
    gannDialog.unmount()
  }
})

it('文本页渲染 codec 声明的文字显示字段', async () => {
  const drawing: DrawingObject = {
    ...createDrawingObject('range'),
    kind: 'date-price-range',
    params: { showPrice: true, showDate: true },
  }
  const wrapper = await mountDialog(drawing, '文本')
  try {
    const checkbox = wrapper.get('input[type="checkbox"][aria-label="显示价格"]')
    ;(checkbox.element as HTMLInputElement).checked = false
    await checkbox.trigger('change')
    expect(wrapper.emitted('apply')).toEqual([[{ 'params.showPrice': false }]])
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
    expect(wrapper.emitted('apply')?.at(-1)).toEqual([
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
