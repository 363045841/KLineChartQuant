/** 新增工具族的几何不变量：按 Vela 的锚点语义验证，而不是只验证“能生成 primitive”。 */

import { describe, expect, it } from 'vitest'
import { DRAWING_KIND_VALUES, requireDrawingType } from '../../index'
import { createLinearProjection, createResolvedDrawing } from '../../__tests__/helpers/drawingTestKit'
import { resolveShapeGeometry } from '../base'
import { shapeToPrimitives } from '../paint'
import type { DrawingProjection } from '../types'

const TWO = [
  { id: 'a', type: 'point' as const, index: 0, price: 100 },
  { id: 'b', type: 'point' as const, index: 10, price: 200 },
]
const THREE = [...TWO, { id: 'c', type: 'point' as const, index: 10, price: 300 }]

/** 价格行为/数据工具需要序列。 */
function seriesProjection(): DrawingProjection {
  return {
    ...createLinearProjection(),
    seriesData: Array.from({ length: 20 }, (_, index) => ({
      timestamp: index * 1000,
      open: 100 + index,
      high: 102 + index,
      low: 98 + index,
      close: 101 + index,
      volume: 100,
    })),
  }
}

describe('rewritten extra tools', () => {
  it('Fib 只声明会被几何消费的档位显示设置', () => {
    const fan = requireDrawingType('fib-fan')
    const projection = createLinearProjection()
    const shown = resolveShapeGeometry(fan, createResolvedDrawing('fib-fan', TWO), projection)
    const hidden = resolveShapeGeometry(fan, createResolvedDrawing('fib-fan', TWO, { showRatios: false }), projection)
    expect(shown?.texts?.length).toBeGreaterThan(0)
    expect(hidden?.texts).toBeUndefined()
    expect(hidden?.segments).toEqual(shown?.segments)
    expect(requireDrawingType('fib-circles').settings().fields.map((field) => field.path)).not.toContain('params.showRatios')
  })

  it('VWAP 逐根累计加权均价和方差，跳过尚无成交量的前缀', () => {
    const data = seriesProjection().seriesData.slice(0, 3).map((bar, index) => ({
      ...bar, close: [1000, 10, 16][index]!, volume: [0, 1, 3][index]!,
    }))
    const drawing = createResolvedDrawing('anchored-vwap', [TWO[0]!], { multiplier: 1 })
    const geometry = resolveShapeGeometry(requireDrawingType('anchored-vwap'), drawing, {
      ...createLinearProjection(), seriesData: data, yOf: (price) => price,
    })
    expect(geometry?.outlines).toHaveLength(1)
    expect(geometry?.outlines?.[0]?.points.map((point) => point.y)).toEqual([10, 14.5])
    // 带宽只有半透明填充，上轨/下轨不生成描边原语。
    const type = requireDrawingType('anchored-vwap')
    expect(type.anchorSpec().inputs[0]).toMatchObject({ storage: 'vertical', free: 'x' })
    expect(type.axisLabels).toBe('time')
    expect(geometry?.handles).toEqual([
      { point: geometry!.outlines![0]!.points[0], anchorIndex: 0 },
    ])
    expect(shapeToPrimitives(drawing, geometry!, type).map((primitive) => primitive.kind)).toEqual([
      'area', 'polyline',
    ])
    expect(geometry?.priceRange?.min).toBe(10)
    expect(geometry?.priceRange?.max).toBeCloseTo(14.5 + Math.sqrt(6.75))
  })

  it('FRVP 只统计两个锚点之间的成交，并在 POC 位于边缘时继续扩展价值区', () => {
    const drawing = createResolvedDrawing('fixed-range-vp', [
      { ...TWO[0]!, index: 1, price: 100 }, { ...TWO[1]!, index: 2, price: 130 },
    ], { rows: 3, valueAreaPct: 100 })
    const data = seriesProjection().seriesData.slice(0, 4).map((bar, index) => ({
      ...bar, close: [125, 105, 115, 125][index]!, volume: [1000, 4, 2, 1000][index]!,
    }))
    const geometry = resolveShapeGeometry(requireDrawingType('fixed-range-vp'), drawing, {
      ...createLinearProjection(), seriesData: data,
    })
    expect(geometry?.texts?.[0]?.value).toBe('POC 105')
    expect(geometry?.areas?.[0]?.style?.fill).toBe(geometry?.areas?.[1]?.style?.fill)
    expect(geometry?.areas?.[2]?.points.map((point) => point.x)).toEqual([10, 10, 10, 10])
  })

  it('FibFan 的 ratio=1 射线在第二锚点 x 处经过第二锚点 y', () => {
    const drawing = createResolvedDrawing('fib-fan', TWO)
    const projection = createLinearProjection()
    const geometry = resolveShapeGeometry(requireDrawingType('fib-fan'), drawing, projection)
    const secondX = projection.xOf(10)
    const secondY = projection.yOf(200)
    expect(geometry?.segments?.some((segment) => {
      const dx = segment.b.x - segment.a.x
      if (Math.abs(dx) < 1e-9) return false
      const t = (secondX - segment.a.x) / dx
      return t >= 0 && t <= 1 && Math.abs(segment.a.y + (segment.b.y - segment.a.y) * t - secondY) < 1e-6
    })).toBe(true)
  })

  it('FibChannel 的档位 0 是基线，档位 1 经过第三锚点偏移', () => {
    const drawing = createResolvedDrawing('fib-channel', THREE, {
      levels: [
        { ratio: 0, color: '#111111', enabled: true },
        { ratio: 1, color: '#222222', enabled: true },
      ],
    })
    const projection = createLinearProjection()
    const segments = resolveShapeGeometry(requireDrawingType('fib-channel'), drawing, projection)?.segments ?? []
    expect(segments).toHaveLength(2)
    expect(segments[0]).toMatchObject({ a: { x: 0, y: 100 }, b: { x: 100, y: 0 } })
    expect(segments[1]).toMatchObject({ a: { x: 100, y: -100 }, b: { x: 200, y: -200 } })
  })

  it.each(['pitchfork', 'schiff-pitchfork', 'modified-schiff-pitchfork', 'inside-pitchfork'] as const)(
    '%s 输出中轨、两条叉线与基线',
    (kind) => {
      const geometry = resolveShapeGeometry(requireDrawingType(kind), createResolvedDrawing(kind, THREE), createLinearProjection())
      expect(geometry?.segments?.length).toBeGreaterThanOrEqual(3)
    },
  )

  it('FVG 的缺口来自第一根和第三根蜡烛，而不是中间蜡烛实体', () => {
    const drawing = createResolvedDrawing('fair-value-gap', [
      { id: 'a', type: 'point', index: 1, price: 100 },
    ])
    const projection = seriesProjection() as DrawingProjection & {
      seriesData: Array<{ timestamp: number; open: number; high: number; low: number; close: number; volume: number }>
    }
    projection.seriesData = [
      { timestamp: 0, open: 95, high: 100, low: 90, close: 98, volume: 100 },
      { timestamp: 1000, open: 105, high: 108, low: 102, close: 106, volume: 100 },
      { timestamp: 2000, open: 112, high: 118, low: 110, close: 116, volume: 100 },
    ]
    const geometry = resolveShapeGeometry(requireDrawingType('fair-value-gap'), drawing, projection)
    expect(geometry?.areas?.length).toBe(1)
    expect(geometry?.areas?.[0]?.points).toHaveLength(4)
  })

  it('每个新增工具都能在合法锚点上生成几何', () => {
    const kinds = DRAWING_KIND_VALUES.filter((kind) =>
      [
        'fib-fan',
        'fib-time-zones',
        'fib-channel',
        'fib-speed-fan',
        'trend-fib-time',
        'fib-circles',
        'fib-arcs',
        'fib-wedge',
        'fib-spiral',
        'note',
        'callout',
        'comment',
        'price-note',
        'price-label',
        'signpost',
        'order-block',
        'liquidity',
        'flag-mark',
        'icon-stamp',
        'dedekind',
        'sonic',
        'supersonic',
        'golden-sonic',
        'golden-supersonic',
        'anchored-vwap',
        'fixed-range-vp',
        'magnifier',
      ].includes(kind),
    )
    const projection = seriesProjection()
    for (const kind of kinds) {
      const type = requireDrawingType(kind)
      const drawing = createResolvedDrawing(kind, THREE)
      expect(resolveShapeGeometry(type, drawing, projection), kind).not.toBeNull()
    }
  })
})
