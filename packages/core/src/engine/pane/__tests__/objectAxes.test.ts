/**
 * 轴命令的域内行为：Pane 级平移按轴派发、轴手势缩放接管自动口径。
 *
 * 轴配置是完整状态；这里用真实 PriceScale 与配置状态验证单次提交、
 * 锚点不变式与自动接管。交互层只负责把指针增量送进来。
 */
import { describe, expect, it, vi } from 'vitest'

import type { ObjectAxesDependencies } from '@/engine/pane/axisTypes'
import { createObjectAxesApi } from '@/engine/pane/impl/objectAxes'
import { type PriceRange, PriceScale } from '@/engine/scale'
import { createAxisState } from '@/engine/state/axisState'
import {
  PRICE_AXIS_RANGE_MODE,
  type PriceAxisRangeMode,
} from '@/foundation/config/priceAxisRangeMode'
import { createSignal } from '@/foundation/reactivity/signal'
import type { ChartWorkspaceId } from '@/foundation/types/chartView'
import { ScaleType } from '@/foundation/types/scaleType'

const MANUAL = PRICE_AXIS_RANGE_MODE.Manual
const ALL = PRICE_AXIS_RANGE_MODE.All
const PRICE_AXIS = 'axis:main:price'
const INDICATOR_AXIS = 'axis:main:indicator:test'

/** 双轴 Pane：价格轴与副图轴；用例各自声明模式与已保存范围。 */
function mountAxes(fixture: {
  modes: Readonly<Record<string, PriceAxisRangeMode>>
  ranges?: Readonly<Record<string, PriceRange>>
}) {
  const scales = new Map<string, PriceScale>()
  for (const axisId of Object.keys(fixture.modes)) {
    const scale = new PriceScale()
    scale.setRange(fixture.ranges?.[axisId] ?? { minPrice: 100, maxPrice: 200 })
    scale.setHeight(400)
    scales.set(axisId, scale)
  }
  const state = createAxisState(createSignal<ChartWorkspaceId>('kline'))
  state.actions.synchronize('kline', new Set(scales.keys()))
  for (const [axisId, mode] of Object.entries(fixture.modes)) {
    if (mode === MANUAL) {
      state.actions.setRange(axisId, {
        mode: MANUAL,
        range: fixture.ranges?.[axisId] ?? { minPrice: 100, maxPrice: 200 },
      })
    } else state.actions.setRange(axisId, { mode })
  }

  const project = vi.fn()
  const specs = () =>
    [...scales.keys()].map((axisId) => ({
      paneId: 'main',
      axisId,
      isPriceSeries: axisId === PRICE_AXIS,
      decimals: 2,
      visible: true,
      objectIds: [axisId === PRICE_AXIS ? 'candle' : 'indicator'],
      config: state.readonly.configs.peek()[axisId]!,
    }))
  const deps: ObjectAxesDependencies = {
    listAxes: specs,
    getAxisPaneId: (axisId) => (scales.has(axisId) ? 'main' : undefined),
    getPane: (paneId) =>
      paneId === 'main'
        ? {
            axes: [...scales.keys()].map((axisId) => ({ axisId })),
            axis: (axisId: string) => {
              const scale = scales.get(axisId)
              if (!scale) throw new Error(`未注册轴：${axisId}`)
              return scale
            },
          }
        : undefined,
    getLayout: () => ({}),
    availableRangeModes: () => [ALL, MANUAL],
    ranges: state,
    project,
  }
  return { api: createObjectAxesApi(deps), state, project, scales }
}

describe('百分比刻度', () => {
  it('价格轴在线性或对数模式下可以选择自动基准', () => {
    const { api, scales } = mountAxes({ modes: { [PRICE_AXIS]: ALL } })
    scales.get(PRICE_AXIS)!.setBasePrice(123)

    for (const type of [ScaleType.Linear, ScaleType.Log]) {
      api.setScaleType(PRICE_AXIS, type)
      expect(api.configuration(PRICE_AXIS)).toMatchObject({
        canSelectPercent: true,
        baseValue: null,
      })

      api.setScaleType(PRICE_AXIS, ScaleType.Percent)
      expect(api.configuration(PRICE_AXIS)).toMatchObject({
        config: { scale: { type: ScaleType.Percent, base: { mode: 'auto' } } },
        canSelectPercent: true,
        baseValue: 123,
      })
    }
  })

  it('指标轴需要显式基准，已有百分比配置可复用', () => {
    const { api } = mountAxes({ modes: { [INDICATOR_AXIS]: ALL } })

    expect(api.configuration(INDICATOR_AXIS).canSelectPercent).toBe(false)
    expect(() => api.setScaleType(INDICATOR_AXIS, ScaleType.Percent)).toThrow('基准值')

    api.setScaleType(INDICATOR_AXIS, ScaleType.Percent, 100)
    expect(api.configuration(INDICATOR_AXIS).canSelectPercent).toBe(true)
    api.setScaleType(INDICATOR_AXIS, ScaleType.Percent)
    expect(api.configuration(INDICATOR_AXIS).baseValue).toBe(100)
  })
})

describe('panPane', () => {
  it.each([
    {
      name: '单条手动轴',
      modes: { [PRICE_AXIS]: MANUAL, [INDICATOR_AXIS]: ALL },
      expected: true,
      expectedRange: { mode: MANUAL, range: { minPrice: 105, maxPrice: 205 } },
      writes: 1,
    },
    {
      name: '没有手动轴',
      modes: { [PRICE_AXIS]: ALL, [INDICATOR_AXIS]: ALL },
      expected: false,
      expectedRange: { mode: ALL },
      writes: 0,
    },
  ])('$name：只提交一次并只投影一次', ({ modes, expected, expectedRange, writes }) => {
    const { api, state, project } = mountAxes({ modes })
    const setRanges = vi.spyOn(state.actions, 'setManualRanges')

    expect(api.panPane('main', 20)).toBe(expected)
    expect(state.readonly.configs.peek()[PRICE_AXIS]?.range).toEqual(expectedRange)
    expect(setRanges).toHaveBeenCalledTimes(writes)
    expect(project).toHaveBeenCalledTimes(writes)
  })

  it('多条手动轴一次快照提交，不产生逐轴中间态', () => {
    const { api, state, project } = mountAxes({
      modes: { [PRICE_AXIS]: MANUAL, [INDICATOR_AXIS]: MANUAL },
    })
    const setRanges = vi.spyOn(state.actions, 'setManualRanges')

    expect(api.panPane('main', 20)).toBe(true)

    expect(setRanges).toHaveBeenCalledTimes(1)
    expect(setRanges.mock.calls[0]?.[0]).toHaveLength(2)
    expect(state.readonly.configs.peek()[PRICE_AXIS]?.range).toMatchObject({
      range: { minPrice: 105, maxPrice: 205 },
    })
    expect(state.readonly.configs.peek()[INDICATOR_AXIS]?.range).toMatchObject({
      range: { minPrice: 105, maxPrice: 205 },
    })
    expect(project).toHaveBeenCalledTimes(1)
  })
})

describe('zoomAxis', () => {
  it('自动轴接管为手动，并保持锚点价格在原像素位置', () => {
    const { api, state, project, scales } = mountAxes({ modes: { [PRICE_AXIS]: ALL } })
    const scale = scales.get(PRICE_AXIS)!

    api.zoomAxis(PRICE_AXIS, -100, 100)

    const next = state.readonly.configs.peek()[PRICE_AXIS]!.range
    expect(next.mode).toBe(MANUAL)
    if (next.mode !== MANUAL || next.range === null) throw new Error('缩放后应为手动范围')
    // 显示范围 100..200、高 400、锚点 y=100 对应价格 175；缩放后它仍应落在 y=100。
    scale.setRange(next.range)
    expect(scale.priceToY(175)).toBeCloseTo(100, 6)
    expect(project).toHaveBeenCalledTimes(1)
  })

  it('手动轴直接写范围，不重复接管模式', () => {
    const { api, state, project } = mountAxes({
      modes: { [PRICE_AXIS]: MANUAL },
      ranges: { [PRICE_AXIS]: { minPrice: 100, maxPrice: 200 } },
    })
    const setRange = vi.spyOn(state.actions, 'setRange')

    api.zoomAxis(PRICE_AXIS, -100, 100)

    expect(setRange).not.toHaveBeenCalled()
    const range = state.readonly.configs.peek()[PRICE_AXIS]!.range
    if (range.mode !== MANUAL || range.range === null) throw new Error('缩放后应为手动范围')
    expect(range.range.minPrice).not.toBe(100)
    expect(project).toHaveBeenCalledTimes(1)
  })

  it('手动模式没有初始化范围时拒绝直接写范围', () => {
    const { state } = mountAxes({ modes: { [PRICE_AXIS]: ALL } })
    expect(() =>
      state.actions.setManualRange(PRICE_AXIS, { minPrice: 100, maxPrice: 200 }),
    ).toThrow('没有手动范围')
    expect(state.readonly.configs.peek()[PRICE_AXIS]?.range).toEqual({ mode: ALL })
  })
})
