/** 画布浮条模板门面用例：schema 过滤、应用写入与仅单选可保存。 */

import type { SettingsPatch } from '@363045841yyt/klinechart-core'
import type { DrawingTemplate } from '@363045841yyt/klinechart-core/engine/drawing'
import { describe, expect, it, vi } from 'vitest'
import { effectScope, nextTick, ref } from 'vue'
import { createDrawingObject } from '../../__tests__/_drawingFixture.js'
import { createMemoryTemplateStore } from '../../__tests__/_templateStoreFixture.js'
import { useCanvasDrawingTemplates } from './useCanvasDrawingTemplates.js'

function setup(seed: Record<string, DrawingTemplate[]> = {}) {
  const selection = ref([createDrawingObject('first')])
  const applySettings = vi.fn<(patch: SettingsPatch) => void>()
  const { store } = createMemoryTemplateStore(seed)
  const scope = effectScope()
  const actions = scope.run(() =>
    useCanvasDrawingTemplates(selection, applySettings, store),
  )!
  return { selection, applySettings, actions, stop: () => scope.stop() }
}

describe('canvas drawing templates', () => {
  it('按当前 schema 过滤模板字段并一次提交 patch', async () => {
    const template = {
      name: 'saved',
      settings: {
        'style.stroke': '#123456',
        'style.strokeWidth': 3,
        'style.strokeStyle': 'dashed',
        'style.fill': '#654321',
        'params.unknown': 1,
      },
    }
    const fixture = setup({ 'trend-line': [template] })
    try {
      await fixture.actions.reload()
      expect(fixture.actions.names.value).toEqual(['saved'])

      fixture.actions.apply('saved')
      expect(fixture.applySettings).toHaveBeenCalledWith({
        'style.stroke': '#123456',
        'style.strokeWidth': 3,
        'style.strokeStyle': 'dashed',
      })
    } finally {
      fixture.stop()
    }
  })

  it('保存与同名更新写回列表，多选不提供保存', async () => {
    const fixture = setup()
    try {
      fixture.selection.value[0]!.style = { stroke: '#abcdef', strokeWidth: 2 }
      await fixture.actions.reload()
      await fixture.actions.save('新模板')
      expect(fixture.actions.names.value).toEqual(['新模板'])

      fixture.selection.value[0]!.style.stroke = '#000000'
      await fixture.actions.saveExisting('新模板')
      expect(fixture.actions.names.value).toEqual(['新模板'])
      expect(fixture.actions.savedName.value).toBe('新模板')

      fixture.selection.value = [createDrawingObject('first'), createDrawingObject('second')]
      await nextTick()
      fixture.actions.openSave()
      expect(fixture.actions.showSave.value).toBe(false)
      await fixture.actions.save('多选')
      expect(fixture.actions.names.value).toEqual(['新模板'])
    } finally {
      fixture.stop()
    }
  })

  it('删除模板后列表同步移除', async () => {
    const fixture = setup({
      'trend-line': [{ name: '一', settings: { 'style.stroke': '#123456' } }],
    })
    try {
      await fixture.actions.reload()
      await fixture.actions.remove('一')
      expect(fixture.actions.names.value).toEqual([])
    } finally {
      fixture.stop()
    }
  })
})
