/** 轴菜单绑定单条轴：K 线口径只出现在主价格轴，自动开关与口径是两个维度。 */
import type { ChartSettings } from '@363045841yyt/klinechart-core/config'
import {
  AUTO_PRICE_AXIS_RANGE_MODES,
  normalizeSettings,
  PRICE_AXIS_RANGE_MODE,
  ScaleType,
} from '@363045841yyt/klinechart-core/config'
import type { PaneGeometry } from '@363045841yyt/klinechart-core/controllers'
import { createSignal } from '@363045841yyt/klinechart-core/reactivity'
import { describe, expect, it, vi } from 'vitest'
import { shallowRef } from 'vue'
import { usePriceAxisMenu } from '../usePriceAxisMenu.js'

const INDICATOR_AXIS = 'object:indicator-b'
const PRICE_AXIS = 'object:plugin:candle'
const AUTO_TOGGLE = 'auto-range'

/** 构造菜单与最小控制器：只有设置、几何与四个轴命令，轴配置由用例声明。 */
function createMenu(options: {
  axisId: string
  rangeMode?: (typeof PRICE_AXIS_RANGE_MODE)[keyof typeof PRICE_AXIS_RANGE_MODE]
  scaleType?: ScaleType
  availableRangeModes?: ReadonlyArray<
    (typeof PRICE_AXIS_RANGE_MODE)[keyof typeof PRICE_AXIS_RANGE_MODE]
  >
}) {
  const { axisId } = options
  const availableRangeModes = options.availableRangeModes ?? [
    PRICE_AXIS_RANGE_MODE.All,
    PRICE_AXIS_RANGE_MODE.Manual,
  ]
  const configuration = {
    scaleType: options.scaleType ?? ScaleType.Linear,
    rangeMode: options.rangeMode ?? PRICE_AXIS_RANGE_MODE.All,
    availableRangeModes,
    baseValue: null,
  }
  const settings = createSignal<ChartSettings>(normalizeSettings({ priceAxisPosition: 'right' }))
  const paneGeometry = createSignal<ReadonlyArray<PaneGeometry>>([
    {
      id: 'main',
      top: 0,
      height: 600,
      axisWidth: 80,
      axisColumns: [{ axisId, left: 0, width: 80, configuration }],
    },
  ])
  const axes = {
    configuration: vi.fn(() => configuration),
    setScaleType: vi.fn(),
    setRangeMode: vi.fn(),
    resetRange: vi.fn(),
  }
  const applySettings = vi.fn()
  const menu = usePriceAxisMenu(
    shallowRef({ settings, paneGeometry, axes }),
    applySettings,
    () => axisId,
  )
  return { menu, axes, applySettings }
}

/** 纵轴模式分组的菜单项；两个用例共用同一读取入口。 */
function rangeItems(menu: ReturnType<typeof createMenu>['menu']) {
  return menu.groups.value.find((group) => group.id === 'rangeMode')!.items
}

describe('轴菜单', () => {
  it('命令与快捷按钮只作用于绑定轴', () => {
    const { menu, axes, applySettings } = createMenu({ axisId: INDICATOR_AXIS })

    menu.select('scaleType', ScaleType.Log)
    expect(axes.setScaleType).toHaveBeenCalledWith(INDICATOR_AXIS, ScaleType.Log)

    menu.selectShortcut(menu.shortcuts[0]!)
    expect(axes.setRangeMode).toHaveBeenCalledWith(INDICATOR_AXIS, PRICE_AXIS_RANGE_MODE.Manual)

    menu.select('reset', 'reset-price-axis')
    expect(axes.resetRange).toHaveBeenCalledWith(INDICATOR_AXIS)

    menu.select('priceAxisPosition', 'left')
    expect(applySettings).toHaveBeenCalledWith(
      expect.objectContaining({ priceAxisPosition: 'left' }),
    )
  })

  it('手动状态下再次点击快捷按钮回到自动', () => {
    const { menu, axes } = createMenu({
      axisId: PRICE_AXIS,
      rangeMode: PRICE_AXIS_RANGE_MODE.Manual,
    })

    menu.selectShortcut(menu.shortcuts[0]!)

    expect(axes.setRangeMode).toHaveBeenCalledWith(PRICE_AXIS, PRICE_AXIS_RANGE_MODE.All)
  })

  it.each([
    {
      name: 'K 线主价格轴',
      axisId: PRICE_AXIS,
      availableRangeModes: [...AUTO_PRICE_AXIS_RANGE_MODES, PRICE_AXIS_RANGE_MODE.Manual],
      modes: [...AUTO_PRICE_AXIS_RANGE_MODES],
    },
    {
      name: 'K 线指标轴',
      axisId: INDICATOR_AXIS,
      availableRangeModes: [PRICE_AXIS_RANGE_MODE.All, PRICE_AXIS_RANGE_MODE.Manual],
      modes: [],
    },
  ])('$name 按轴配置渲染可选口径', ({ axisId, availableRangeModes, modes }) => {
    const { menu } = createMenu({ axisId, availableRangeModes })

    expect(rangeItems(menu).map((item) => item.id)).toEqual([AUTO_TOGGLE, ...modes])
  })
})
