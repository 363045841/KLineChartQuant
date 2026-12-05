/** 验证设置文本与绘图模型共用同一套标签目标。 */
import type { DrawingObject } from '@363045841yyt/klinechart-core/controllers'
import { mount } from '@vue/test-utils'
import { createDrawingObject } from '@vue-src/__tests__/_drawingFixture.js'
import { expect, it } from 'vitest'
import DrawingSettingsDialog from './DrawingSettingsDialog.vue'

/** 打开实际的文本页，替换外层弹窗以避免 Teleport。 */
async function openTextSettings(drawing: DrawingObject) {
  const wrapper = mount(DrawingSettingsDialog, {
    props: { show: true, drawing, editableStyleKeys: ['stroke'] },
    global: {
      stubs: { BaseModal: { template: '<section><slot name="tabs" /><slot /></section>' } },
    },
  })
  const textTab = wrapper.findAll('[role="tab"]').find((tab) => tab.text() === '文本')
  if (!textTab) throw new Error('Missing text tab')
  await textTab.trigger('click')
  return wrapper
}

it('shows a vertical-line label in the textarea and saves to line', async () => {
  const drawing: DrawingObject = {
    ...createDrawingObject('event'),
    kind: 'vertical-line',
    labels: { line: { text: 'Listing\\nFirst trade', position: 'start' } },
  }
  const wrapper = await openTextSettings(drawing)
  try {
    const field = wrapper.get('textarea')
    expect(field.element.value).toBe('Listing\nFirst trade')
    expect(wrapper.find('select').exists()).toBe(false)
    await field.setValue('Updated event')
    expect(wrapper.emitted('updateText')).toEqual([['line', 'Updated event', 'start']])
  } finally {
    wrapper.unmount()
  }
})

it('reads and edits each named rectangle label independently', async () => {
  const drawing: DrawingObject = {
    ...createDrawingObject('range'),
    kind: 'rectangle',
    labels: {
      top: { text: 'Resistance', position: 'start' },
      inside: { text: 'Price range', position: 'center' },
    },
  }
  const wrapper = await openTextSettings(drawing)
  try {
    const target = wrapper.get('select')
    const field = wrapper.get('textarea')
    expect(target.element.value).toBe('top')
    expect(field.element.value).toBe('Resistance')
    await target.setValue('inside')
    expect(field.element.value).toBe('Price range')
    await field.setValue('Tight consolidation')
    expect(wrapper.emitted('updateText')).toEqual([['inside', 'Tight consolidation', 'center']])
  } finally {
    wrapper.unmount()
  }
})

it('shows the text tab for an open contour shape', async () => {
  const drawing: DrawingObject = {
    ...createDrawingObject('arc'),
    kind: 'arc',
    labels: { inside: { text: 'Measured move', position: 'center' } },
  }
  const wrapper = await openTextSettings(drawing)
  try {
    expect(wrapper.get('textarea').element.value).toBe('Measured move')
  } finally {
    wrapper.unmount()
  }
})

it('edits gann levels through the params tab and emits the complete table', async () => {
  const drawing: DrawingObject = {
    ...createDrawingObject('gann'),
    kind: 'gann-box',
    params: {
      levels: [
        { ratio: 0.25, color: '#ef5350', enabled: true, label: '0.25' },
        { ratio: 0.5, color: '#26a69a', enabled: false, label: '0.5' },
      ],
    },
  }
  const wrapper = mount(DrawingSettingsDialog, {
    props: { show: true, drawing, editableStyleKeys: ['stroke'] },
    global: {
      stubs: { BaseModal: { template: '<section><slot name="tabs" /><slot /></section>' } },
    },
  })
  try {
    const paramsTab = wrapper.findAll('[role="tab"]').find((tab) => tab.text() === '参数')
    if (!paramsTab) throw new Error('Missing params tab')
    await paramsTab.trigger('click')

    const label = wrapper.get('input[aria-label="档位标签"]')
    await label.setValue('0.25x')
    await label.trigger('change')

    expect(wrapper.emitted('updateParams')?.[0]).toEqual([
      {
        levels: [
          { ratio: 0.25, color: '#ef5350', enabled: true, label: '0.25x' },
          { ratio: 0.5, color: '#26a69a', enabled: false, label: '0.5' },
        ],
      },
    ])
  } finally {
    wrapper.unmount()
  }
})

it('edits number and boolean params through the generic params tab', async () => {
  const params = {
    accountBalance: 10_000,
    riskPercent: 1,
    showPrices: true,
    showLabels: true,
  }
  const drawing: DrawingObject = {
    ...createDrawingObject('position'),
    kind: 'position',
    params,
  }
  const wrapper = mount(DrawingSettingsDialog, {
    props: { show: true, drawing, editableStyleKeys: ['stroke', 'fill'] },
    global: {
      stubs: { BaseModal: { template: '<section><slot name="tabs" /><slot /></section>' } },
    },
  })
  try {
    const paramsTab = wrapper.findAll('[role="tab"]').find((tab) => tab.text() === '参数')
    if (!paramsTab) throw new Error('Missing params tab')
    await paramsTab.trigger('click')

    const balance = wrapper.get('input[type="number"]')
    ;(balance.element as HTMLInputElement).value = '20000'
    await balance.trigger('change')
    expect(wrapper.emitted('updateParams')?.[0]).toEqual([{ ...params, accountBalance: 20_000 }])

    const checkboxes = wrapper.findAll('input[type="checkbox"]')
    ;(checkboxes[1]!.element as HTMLInputElement).checked = false
    await checkboxes[1]!.trigger('change')
    expect(wrapper.emitted('updateParams')?.[1]).toEqual([{ ...params, showLabels: false }])
  } finally {
    wrapper.unmount()
  }
})
