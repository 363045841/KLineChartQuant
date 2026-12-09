/** 轴菜单：配置来自 Core，显示侧与范围命令都按 axisId 寻址。 */
import { PRICE_AXIS_RANGE_MODE, ScaleType } from '@363045841yyt/klinechart-core/config'
import { createSignal } from '@363045841yyt/klinechart-core/reactivity'
import { describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { type AxisMenuController, useAxisMenu } from '../useAxisMenu.js'

const AXIS_ID = 'axis:main:price'

function createController(overrides: Partial<AxisMenuController['axes']> = {}) {
  const configuration = vi.fn(() => ({
    config: {
      side: 'right' as const,
      scale: { type: ScaleType.Linear },
      range: { mode: PRICE_AXIS_RANGE_MODE.All },
    },
    availableRangeModes: [PRICE_AXIS_RANGE_MODE.All, PRICE_AXIS_RANGE_MODE.Manual],
    canSelectPercent: true,
    baseValue: null,
  }))
  const controller: AxisMenuController = {
    axisConfigs: createSignal({}),
    paneGeometry: createSignal([]),
    axes: {
      configuration,
      setScaleType: vi.fn(),
      setRangeMode: vi.fn(),
      setSide: vi.fn(),
      resetAxis: vi.fn(),
      ...overrides,
    },
  }
  return { controller, configuration }
}

const COMMANDS: ReadonlyArray<{
  readonly name: string
  readonly group: string
  readonly item: string
  readonly method: 'setScaleType' | 'setRangeMode' | 'setSide' | 'resetAxis'
  readonly expected: ReadonlyArray<unknown>
}> = [
  {
    name: '刻度',
    group: 'scaleType',
    item: ScaleType.Log,
    method: 'setScaleType',
    expected: [AXIS_ID, ScaleType.Log],
  },
  {
    name: '范围',
    group: 'rangeMode',
    item: PRICE_AXIS_RANGE_MODE.All,
    method: 'setRangeMode',
    expected: [AXIS_ID, PRICE_AXIS_RANGE_MODE.All],
  },
  {
    name: '显示侧',
    group: 'side',
    item: 'left',
    method: 'setSide',
    expected: [AXIS_ID, 'left'],
  },
  {
    name: '重置',
    group: 'reset',
    item: 'reset-axis',
    method: 'resetAxis',
    expected: [AXIS_ID],
  },
]

describe('useAxisMenu', () => {
  it('reads the effective configuration for the bound axis', () => {
    const { controller } = createController()
    const menu = useAxisMenu(ref(controller), () => AXIS_ID)
    expect(menu.configuration.value?.config.scale.type).toBe(ScaleType.Linear)
    expect(menu.configuration.value?.config.side).toBe('right')
  })

  it.each(COMMANDS)('把$name命令路由到绑定轴', ({ group, item, method, expected }) => {
    const { controller } = createController()
    const menu = useAxisMenu(ref(controller), () => AXIS_ID)

    menu.select(group, item)

    expect(controller.axes[method]).toHaveBeenCalledWith(...expected)
  })

  it.each([true, false])('按 Core 切换资格渲染百分比菜单项 (%s)', (canSelectPercent) => {
    const { controller, configuration } = createController()
    configuration.mockReturnValue({ ...configuration(), canSelectPercent })
    const menu = useAxisMenu(ref(controller), () => AXIS_ID)
    const item = menu.groups.value
      .find((group) => group.id === 'scaleType')
      ?.items.find((candidate) => candidate.id === ScaleType.Percent)

    expect(item).toMatchObject({
      disabled: !canSelectPercent,
      label: canSelectPercent ? '百分比' : '百分比（需要基准值）',
    })
  })
})
