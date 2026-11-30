/**
 * 轴命令的域内行为：Pane 级平移按轴派发、轴手势缩放接管自动口径。
 *
 * 这里直接用真实 PriceScale 与轴范围状态，验证写入次数、锚点不变式与自动接管的
 * 单次提交；交互层只负责把指针增量送进来，由 interaction 用例覆盖。
 */
import { describe, expect, it, vi } from 'vitest'

import type { ObjectAxesApi, ObjectAxesDependencies } from '@/engine/pane/axisTypes'
import { createObjectAxesApi } from '@/engine/pane/impl/objectAxes'
import { type PriceRange, PriceScale } from '@/engine/scale'
import { createAxisState } from '@/engine/state/axisState'
import { createPaneState } from '@/engine/state/paneState'
import {
  PRICE_AXIS_RANGE_MODE,
  type PriceAxisRangeMode,
} from '@/foundation/config/priceAxisRangeMode'

const MANUAL = PRICE_AXIS_RANGE_MODE.Manual
const ALL = PRICE_AXIS_RANGE_MODE.All

/** 双轴 Pane：a 为价格轴，b 为副图轴；用例各自声明模式与已保存范围。 */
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
  const state = createAxisState(fixture.modes)
  for (const [axisId, range] of Object.entries(fixture.ranges ?? {}))
    if (fixture.modes[axisId] === MANUAL) state.actions.useManualMode(range, axisId)

  const project = vi.fn()
  const deps: ObjectAxesDependencies = {
    // 绑定按对象展开：同一轴会出现多条，命令层不能按绑定派发。
    listBindings: () =>
      [...scales.keys()].flatMap((axisId) =>
        ['candle', 'indicator'].map((objectId) => ({ objectId, paneId: 'main', axisId })),
      ),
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
    paneState: createPaneState(),
    ranges: state,
    project,
  }
  return { api: createObjectAxesApi(deps), state, project, scales }
}

describe('panPane', () => {
  it('每条手动轴只写一次，自动轴保持拟合，只投影一次', () => {
    const { api, state, project } = mountAxes({
      modes: { a: MANUAL, b: ALL },
      ranges: { a: { minPrice: 100, maxPrice: 200 } },
    })
    const setRange = vi.spyOn(state.actions, 'setRange')

    expect(api.panPane('main', 20)).toBe(true)

    // 内容高 400px、跨度 100：20px 对应 5 个价格。
    expect(state.readonly.paneRanges.peek().a?.range).toEqual({ minPrice: 105, maxPrice: 205 })
    expect(state.readonly.paneRanges.peek().b?.rangeMode).toBe(ALL)
    expect(setRange).toHaveBeenCalledTimes(1)
    expect(project).toHaveBeenCalledTimes(1)
  })

  it('没有手动轴时不写入也不投影', () => {
    const { api, project } = mountAxes({ modes: { a: ALL, b: ALL } })

    expect(api.panPane('main', 20)).toBe(false)
    expect(project).not.toHaveBeenCalled()
  })
})

describe('zoomAxis', () => {
  it('自动轴接管为手动，并保持锚点价格在原像素位置', () => {
    const { api, state, project, scales } = mountAxes({ modes: { a: ALL } })
    const scale = scales.get('a')!

    api.zoomAxis('a', -100, 100)

    const next = state.readonly.paneRanges.peek().a
    expect(next?.rangeMode).toBe(MANUAL)
    expect(next?.range).not.toBeNull()
    // 显示范围 100..200、高 400、锚点 y=100 对应价格 175；缩放后它仍应落在 y=100。
    scale.setRange(next!.range!)
    expect(scale.priceToY(175)).toBeCloseTo(100, 6)
    expect(project).toHaveBeenCalledTimes(1)
  })

  it('手动轴直接写范围，不重复接管模式', () => {
    const { api, state, project } = mountAxes({
      modes: { a: MANUAL },
      ranges: { a: { minPrice: 100, maxPrice: 200 } },
    })
    const useManualMode = vi.spyOn(state.actions, 'useManualMode')

    api.zoomAxis('a', -100, 100)

    expect(useManualMode).not.toHaveBeenCalled()
    expect(state.readonly.paneRanges.peek().a?.range?.minPrice).not.toBe(100)
    expect(project).toHaveBeenCalledTimes(1)
  })

  it('手动模式但范围被清空时重新初始化，而不是静默丢失', () => {
    const { api, state } = mountAxes({ modes: { a: MANUAL } })
    const useManualMode = vi.spyOn(state.actions, 'useManualMode')

    api.zoomAxis('a', -100, 100)

    expect(useManualMode).toHaveBeenCalledTimes(1)
    expect(state.readonly.paneRanges.peek().a?.range).not.toBeNull()
  })
})

describe('零位移', () => {
  it.each([
    ['panPane', (api: ObjectAxesApi) => api.panPane('main', 0)],
    ['zoomAxis', (api: ObjectAxesApi) => api.zoomAxis('a', 0, 100)],
  ])('%s 不提交也不投影', (_command, invoke) => {
    const { api, project } = mountAxes({
      modes: { a: MANUAL },
      ranges: { a: { minPrice: 100, maxPrice: 200 } },
    })

    invoke(api)

    expect(project).not.toHaveBeenCalled()
  })
})
