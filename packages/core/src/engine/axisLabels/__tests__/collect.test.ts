/** 值轴标签收集：各来源只声明语义，轴归属经 Pane 校验后分桶。 */
import type { Plot } from '@363045841yyt/klinechart-plot-contracts'
import { describe, expect, it } from 'vitest'
import {
  createKLineData,
  createMockRenderContext,
  createMockStateReader,
} from '@/engine/__tests__/helpers/renderTestKit'
import type { PaneAxisSpec } from '@/engine/pane/axisTypes'
import type { PlotRenderState } from '@/engine/plots/types'
import { ScaleType } from '@/foundation/types/scaleType'
import { collectAxisLabels } from '../index.js'
import type { ValueAxisLabel } from '../types.js'
import { createValueLabelInput, TEST_COLORS } from './helpers.js'

const PRICE_AXIS: PaneAxisSpec = {
  paneId: 'main',
  axisId: 'price',
  decimals: 2,
  visible: true,
  isPriceSeries: false,
  objectIds: ['ema'],
  config: {
    side: 'right',
    scale: { type: ScaleType.Linear },
    range: { mode: 'all' },
  },
}

/** 构造只声明差异的指标渲染状态。 */
function plotState(overrides: Partial<PlotRenderState> = {}): PlotRenderState {
  return {
    kind: 'plots',
    timestamp: 0,
    params: {},
    valueMin: 0,
    valueMax: 0,
    visibleMin: 0,
    visibleMax: 0,
    plots: [],
    fills: [],
    guides: [],
    guideFills: [],
    ...overrides,
  }
}

/** 只声明数值列的折线输出；颜色逐点给出（生产端已物化）。 */
function linePlot(values: ReadonlyArray<number>, extra: Record<string, unknown> = {}) {
  return {
    kind: 'line' as const,
    id: 'fast',
    label: 'EMA12',
    visible: true,
    offset: 0,
    size: 'auto' as const,
    dash: [],
    data: values.map((value) => ({ value, color: '#2962ff' })),
    ...extra,
  }
}

/** 构造值轴标签输入并收集指定轴的标签。 */
function collectValue(
  input: Partial<Parameters<typeof createValueLabelInput>[1]> = {},
  contextOverrides: Parameters<typeof createMockRenderContext>[0] = {},
): readonly ValueAxisLabel[] {
  const axes = input.axes ?? [PRICE_AXIS]
  const context = createMockRenderContext({
    pane: { axisIds: axes.map((axis) => axis.axisId) },
    data: createKLineData(3),
    ...contextOverrides,
  })
  return collectAxisLabels([createValueLabelInput(context, { axes, ...input })], null).values(
    axes[0]!.axisId,
  )
}

describe('指标输出标签', () => {
  it('取可见窗口最右侧有效值，格式与颜色跟随该点', () => {
    const labels = collectValue({
      indicatorState: createMockStateReader(
        'ema',
        plotState({
          plots: [
            linePlot([1, 2], {
              format: 'volume',
              data: [
                { value: 1, color: '#ff0000' },
                { value: 2, color: '#00ff00' },
              ],
            }),
          ],
        }),
      ),
    })
    expect(labels).toEqual([
      {
        kind: 'value',
        axisId: 'price',
        value: 2,
        format: 'volume',
        background: '#00ff00',
      },
    ])
  })

  it.each<{
    label: string
    plot: Plot
    visibleRange: { start: number; end: number }
    expected: number[]
  }>([
    {
      label: '最新值在窗口外时取窗口内最右值',
      plot: linePlot([1, 2, 3]),
      visibleRange: { start: 0, end: 2 },
      expected: [2],
    },
    {
      label: '窗口内全为空值时不产出标签',
      plot: linePlot([Number.NaN, Number.NaN, 5]),
      visibleRange: { start: 0, end: 2 },
      expected: [],
    },
    {
      label: '正位移把点推入未来槽位时按显示下标取右端',
      plot: linePlot([1, 2], { offset: 1 }),
      visibleRange: { start: 0, end: 3 },
      expected: [2],
    },
  ])('$label', ({ plot, visibleRange, expected }) => {
    const labels = collectValue({
      visibleRange,
      indicatorState: createMockStateReader('ema', plotState({ plots: [plot] })),
    })
    expect(labels.map((label) => label.value)).toEqual(expected)
  })

  it.each<{ label: string; plot: Plot }>([
    { label: '隐藏输出', plot: linePlot([1, 2], { visible: false }) },
    {
      label: 'OHLC 输出',
      plot: {
        kind: 'candle',
        id: 'candle',
        label: 'C',
        visible: true,
        offset: 0,
        data: [
          { open: 1, high: 2, low: 0, close: 1, color: null, wickColor: null, borderColor: null },
        ],
      },
    },
    {
      label: '事件标记',
      plot: {
        ...linePlot([1]),
        kind: 'shape',
        data: [{ value: 1, color: '#2962ff' }],
        location: 'abovebar',
        text: 'HH',
        style: 'xcross',
      },
    },
  ])('$label 不产出轴标签', ({ plot }) => {
    expect(
      collectValue({
        indicatorState: createMockStateReader('ema', plotState({ plots: [plot] })),
      }),
    ).toEqual([])
  })

  it('参考线与数值输出共用同一分桶', () => {
    const labels = collectValue({
      indicatorState: createMockStateReader(
        'ema',
        plotState({
          plots: [linePlot([1, 2])],
          guides: [{ value: 12.5, color: '#f00', dash: [], width: 1 }],
        }),
      ),
    })
    expect(labels.map((label) => label.value)).toEqual([2, 12.5])
  })
})

describe('最新价与十字线标签', () => {
  it('最新价带倒计时第二行并按涨跌取色', () => {
    const labels = collectValue(
      {
        axes: [{ ...PRICE_AXIS, isPriceSeries: true, objectIds: [] }],
        countdown: '05:00',
      },
      {
        data: [
          { timestamp: 1, open: 10, high: 11, low: 9, close: 10, volume: 1 },
          { timestamp: 2, open: 10, high: 12, low: 9, close: 11, volume: 1 },
        ],
      },
    )
    expect(labels).toEqual([
      {
        kind: 'value',
        axisId: 'price',
        value: 11,
        background: TEST_COLORS.upBackground,
        note: '05:00',
      },
    ])
  })

  it('最新价回落时取跌色且无倒计时时无附注行', () => {
    const labels = collectValue(
      {
        axes: [{ ...PRICE_AXIS, isPriceSeries: true, objectIds: [] }],
      },
      {
        data: [
          { timestamp: 1, open: 10, high: 11, low: 9, close: 11, volume: 1 },
          { timestamp: 2, open: 11, high: 11, low: 8, close: 9, volume: 1 },
        ],
      },
    )
    expect(labels[0]).toEqual({
      kind: 'value',
      axisId: 'price',
      value: 9,
      background: TEST_COLORS.downBackground,
    })
  })

  it.each([
    { label: '活动 Pane', active: true, expected: ['price', 'volume'] },
    { label: '非活动 Pane', active: false, expected: [] },
  ])('$label 的十字线标签覆盖每条可见轴', ({ active, expected }) => {
    const axes: PaneAxisSpec[] = [
      { ...PRICE_AXIS, axisId: 'price', objectIds: [] },
      { ...PRICE_AXIS, axisId: 'volume', objectIds: [] },
      { ...PRICE_AXIS, axisId: 'hidden', visible: false, objectIds: [] },
    ]
    const context = createMockRenderContext({
      pane: { axisIds: axes.map((axis) => axis.axisId) },
    })
    const frame = collectAxisLabels(
      [createValueLabelInput(context, { axes, crosshairY: 100, active })],
      null,
    )
    const axisIds = axes.flatMap((axis) => frame.values(axis.axisId).map((label) => label.axisId))
    expect(axisIds).toEqual(expected)
  })
})

describe('绘图标签', () => {
  it('绘图标签进入所属轴分桶', () => {
    const labels = collectValue({
      drawingLabels: [
        { kind: 'value', axisId: 'price', value: 42, background: '#2962ff' },
      ],
    })
    expect(labels).toEqual([
      { kind: 'value', axisId: 'price', value: 42, background: '#2962ff' },
    ])
  })

  it('目标轴不存在时抛错，不转投其他轴', () => {
    expect(() =>
      collectValue({
        drawingLabels: [
          { kind: 'value', axisId: 'unknown', value: 1, background: '#f00' },
        ],
      }),
    ).toThrow(/unknown/)
  })
})
