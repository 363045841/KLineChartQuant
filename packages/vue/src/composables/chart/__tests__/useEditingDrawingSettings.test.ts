/** 图元设置组合式函数：只跟随 Core 派生设置来源重读声明，空目标不访问控制器。 */
import type { SettingsReading } from '@363045841yyt/klinechart-core'
import { createSignal } from '@363045841yyt/klinechart-core/reactivity'
import { describe, expect, it, vi } from 'vitest'
import { shallowRef } from 'vue'
import { type DrawingSettingsReader, useEditingDrawingSettings } from '../useEditingDrawingSettings.js'

/** 带单个对数轴受限字段的设置声明；disabled 表示当前轴是否可以编辑。 */
function logScaleReading(disabled: boolean | undefined): SettingsReading {
  return {
    schema: {
      fields: [
        {
          path: 'params.logScale',
          label: '基于对数价格',
          kind: 'boolean',
          requiresLogScale: true,
          ...(disabled === undefined ? {} : { disabled }),
        },
      ],
    },
    values: { 'params.logScale': true },
    mixed: new Set(),
  }
}

describe('useEditingDrawingSettings', () => {
  it('按 Core 设置来源重读声明，切换图元与清空目标时保持同一入口', () => {
    const key = createSignal('linear')
    let reading = logScaleReading(true)
    const getDrawingSettings = vi.fn((ids: ReadonlyArray<string>) => {
      void ids
      return reading
    })
    const controller = shallowRef<DrawingSettingsReader | null>({
      drawingSettingsKey: key,
      getDrawingSettings,
    })
    const drawing = shallowRef<{ readonly id: string } | null>(null)
    const settings = useEditingDrawingSettings(controller, drawing)

    expect(settings.value.schema.fields).toEqual([])
    expect(getDrawingSettings).not.toHaveBeenCalled()

    drawing.value = { id: 'fib-1' }
    expect(settings.value.schema.fields[0]?.disabled).toBe(true)
    expect(getDrawingSettings).toHaveBeenLastCalledWith(['fib-1'])

    reading = logScaleReading(undefined)
    key.set('log')
    expect(settings.value.schema.fields[0]?.disabled).toBeUndefined()
    expect(getDrawingSettings).toHaveBeenCalledTimes(2)

    drawing.value = null
    expect(settings.value.schema.fields).toEqual([])
    controller.value = null
    expect(settings.value.schema.fields).toEqual([])
    expect(getDrawingSettings).toHaveBeenCalledTimes(2)
  })
})
