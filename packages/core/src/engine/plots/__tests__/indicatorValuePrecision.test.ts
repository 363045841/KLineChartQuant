/** 指标数值文本精度：价格类数值跟随品种 priceDecimals，非价格档位保持原规则。 */

import { Format } from '@363045841yyt/klinechart-plot-contracts'
import { describe, expect, it, vi } from 'vitest'
import {
  createMockBoundRenderContext,
  createMockCanvasContext,
  createMockRenderContext,
  createMockStateReader,
} from '@/engine/__tests__/helpers/renderTestKit.js'
import { createTestDefinitions } from '@/engine/indicators/__tests__/helpers/definitionsTestKit.js'
import { registerPlotIndicatorFixture } from '@/engine/indicators/__tests__/helpers/plotIndicatorTestKit.js'
import type { IndicatorInstanceDescriptor } from '@/engine/indicators/instances/api/indicatorRenderBinding.js'
import { createValueProjection } from '@/engine/axisLabels/impl/format.js'
import { projectLegendColors } from '@/engine/legend/impl/legendColors.js'
import { projectIndicator } from '@/engine/legend/impl/projectLegendContext.js'
import { projectIndicatorTexts } from '@/engine/legend/impl/projectLegendRows.js'
import { createExtremaMarkersLayer } from '@/engine/renderers/extremaMarkers.js'
import { formatPlotValue } from '@/engine/plots/impl/plotValueFormat.js'
import type { PlotRenderState } from '@/engine/plots/types.js'
import { priceDecimals } from '@/foundation/format/quoteText.js'
import { resolveThemeColors } from '@/foundation/tokens/index.js'

/** 三档报价精度：EURUSD 5 位、XAUUSD 3 位、股票 2 位。 */
const PRECISION_CASES = [
  {
    name: 'EURUSD 5 位',
    tickSize: 0.00001,
    decimals: 5,
    price: 1.07754,
    guide: 1.0825,
    expectedPrice: '1.07754',
    expectedGuide: '1.08250',
    range: { minPrice: 1.05, maxPrice: 1.2 },
  },
  {
    name: 'XAUUSD 3 位',
    tickSize: 0.001,
    decimals: 3,
    price: 2350.1234,
    guide: 2345.6789,
    expectedPrice: '2350.123',
    expectedGuide: '2345.679',
    range: { minPrice: 2300, maxPrice: 2400 },
  },
  {
    name: '股票 2 位',
    tickSize: 0.01,
    decimals: 2,
    price: 12.3456,
    guide: 11.2,
    expectedPrice: '12.35',
    expectedGuide: '11.20',
    range: { minPrice: 100, maxPrice: 150 },
  },
] as const

/** 单个可见折线图输出；format 缺省时由图例投影按轴语义决定。 */
function lineState(value: number, format?: Format): PlotRenderState {
  return {
    kind: 'plots',
    timestamp: 0,
    params: {},
    valueMin: value,
    valueMax: value,
    visibleMin: value,
    visibleMax: value,
    plots: [
      {
        kind: 'line',
        id: 'tenkan',
        label: 'Tenkan',
        visible: true,
        offset: 0,
        size: 'auto',
        dash: [],
        data: [{ value, color: '#2962ff' }],
        ...(format === undefined ? {} : { format }),
      },
    ],
    fills: [],
    guides: [],
    guideFills: [],
  }
}

/** 经真实定义绑定与实例目录投影读取图例行，校验图例文本。 */
function indicatorTexts(
  category: 'main' | 'sub',
  state: PlotRenderState,
  decimals: number,
): readonly string[] {
  const definitions = createTestDefinitions()
  const definitionId = category === 'main' ? 'price-probe' : 'oscillator-probe'
  registerPlotIndicatorFixture(definitions, {
    name: definitionId,
    category,
    compute: () => ({ plots: [], fills: [] }),
  })
  const instance: IndicatorInstanceDescriptor = {
    instanceId: 'i1',
    definitionId,
    paneId: category === 'main' ? 'main' : 'sub',
    ordinal: 0,
    hidden: false,
    state: { status: 'ready' },
    inputs: {},
  }
  const colors = resolveThemeColors('light')
  const row = projectIndicator(
    instance,
    createMockStateReader('i1', state),
    [],
    0,
    colors,
    definitions,
    decimals,
  )
  if (!row) throw new Error('Expected indicator legend row')
  return projectIndicatorTexts(row, projectLegendColors(colors)).map((text) => text.text)
}

describe.each(PRECISION_CASES)('指标数值文本精度：$name', (cases) => {
  it('priceDecimals 由最小变动价位推导', () => {
    expect(priceDecimals(cases.tickSize)).toBe(cases.decimals)
  })

  it('price 格式按品种 priceDecimals 展示', () => {
    expect(formatPlotValue(Format.price, cases.price, cases.decimals)).toBe(cases.expectedPrice)
    expect(formatPlotValue(Format.price, cases.guide, cases.decimals)).toBe(cases.expectedGuide)
  })

  it('主图指标缺省 format 的图例值跟随 priceDecimals（Ichimoku 场景）', () => {
    const texts = indicatorTexts('main', lineState(cases.price), cases.decimals)
    expect(texts).toContain(`Tenkan ${cases.expectedPrice}`)
    const explicit = indicatorTexts('sub', lineState(cases.price, Format.price), cases.decimals)
    expect(explicit).toContain(`Tenkan ${cases.expectedPrice}`)
  })

  it('副图非价格指标保持原有位数，不被改成价格精度', () => {
    expect(indicatorTexts('sub', lineState(1.23456), cases.decimals)).toContain('Tenkan 1.235')
    expect(indicatorTexts('sub', lineState(1.23456, Format.percent), cases.decimals)).toContain(
      'Tenkan 1.23%',
    )
  })

  it('涨跌幅百分比、成交量与最小变动档位不随 priceDecimals 改变', () => {
    expect(formatPlotValue(Format.percent, 1.23456, cases.decimals)).toBe('1.23%')
    expect(formatPlotValue(Format.volume, 1234, cases.decimals)).toBe('1.23K')
    expect(formatPlotValue(Format.mintick, 1234.5678901, cases.decimals)).toBe('1234.5678901')
  })

  it.each([
    { role: 'price 输出标签' as const, format: Format.price, expected: cases.expectedPrice },
    { role: '参考线价签' as const, format: undefined, expected: cases.expectedGuide },
  ])('$role 跟随价格轴精度', ({ format, expected }) => {
    const context = createMockRenderContext({
      pane: { yAxis: { getDisplayRange: () => cases.range } },
    })
    const projection = createValueProjection(
      context.pane.axes[0]!.yAxis,
      { decimals: cases.decimals, format: undefined },
      'axis',
      cases.decimals,
    )
    if (projection.kind !== 'value') throw new Error('Expected value projection')
    expect(projection.textFor(format === undefined ? cases.guide : cases.price, format)).toBe(
      expected,
    )
  })

  it('图内最高/最低价水平线价签跟随 priceDecimals', () => {
    const ctx = createMockCanvasContext()
    const context = createMockBoundRenderContext({
      ctx,
      priceDecimals: cases.decimals,
      visiblePriceExtrema: {
        max: cases.price,
        min: cases.guide,
        maxIndex: 4,
        minIndex: 1,
      },
    })
    const layer = createExtremaMarkersLayer('main')
    if (layer.kind !== 'draw-list') throw new Error('Expected draw-list layer')
    layer.paint({ ...context, measureContext: ctx })
    const texts = vi.mocked(ctx.fillText).mock.calls.map(([text]) => text)
    expect(texts).toEqual([cases.expectedPrice, cases.expectedGuide])
  })
})
