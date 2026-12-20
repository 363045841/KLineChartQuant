import type { AxisConfigMap, SettingsReading } from '@363045841yyt/klinechart-core'
import { createSignal } from '@363045841yyt/klinechart-core/reactivity'
import { describe, expect, it, vi } from 'vitest'
import { shallowRef } from 'vue'
import { useEditingDrawingSettings, type DrawingSettingsReader } from '../useEditingDrawingSettings.js'

/** 线性轴配置；只含设置门控依赖的轴类型。 */
const LINEAR_AXIS_CONFIGS: AxisConfigMap = {
  main: { side: 'right', scale: { type: 'linear' }, range: { mode: 'all' } },
}
/** 对数轴配置，用于模拟弹窗打开期间切换轴。 */
const LOG_AXIS_CONFIGS: AxisConfigMap = {
  main: { side: 'right', scale: { type: 'log' }, range: { mode: 'all' } },
}
const EMPTY_READING: SettingsReading = { schema: { fields: [] }, values: {}, mixed: new Set() }

/** 只暴露轴配置信号与设置读取入口的最小控制器替身。 */
function createReaderStub() {
  const axisConfigs = createSignal<AxisConfigMap>(LINEAR_AXIS_CONFIGS)
  const getDrawingSettings = vi.fn((ids: ReadonlyArray<string>): SettingsReading => {
    void ids
    return EMPTY_READING
  })
  const stub: DrawingSettingsReader = { axisConfigs, getDrawingSettings }
  return { axisConfigs, getDrawingSettings, stub }
}

describe('useEditingDrawingSettings', () => {
  it('没有图元时返回空声明且不读取控制器', () => {
    const stub = createReaderStub()
    const drawing = shallowRef<{ readonly id: string } | null>(null)
    const reading = useEditingDrawingSettings(shallowRef(stub.stub), drawing)

    expect(reading.value.schema.fields).toEqual([])
    expect(stub.getDrawingSettings).not.toHaveBeenCalled()
  })

  it('轴类型变化后重新读取声明', () => {
    const stub = createReaderStub()
    const reading = useEditingDrawingSettings(
      shallowRef(stub.stub),
      shallowRef<{ readonly id: string } | null>({ id: 'fib-1' }),
    )

    expect(reading.value).toBe(EMPTY_READING)
    expect(stub.getDrawingSettings).toHaveBeenCalledTimes(1)
    expect(stub.getDrawingSettings).toHaveBeenLastCalledWith(['fib-1'])

    stub.axisConfigs.set(LOG_AXIS_CONFIGS)

    expect(reading.value).toBe(EMPTY_READING)
    expect(stub.getDrawingSettings).toHaveBeenCalledTimes(2)
  })
})
