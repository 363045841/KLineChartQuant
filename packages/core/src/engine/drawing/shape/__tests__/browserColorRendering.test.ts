/** 其他绘图工具消费取色器产生的浏览器格式颜色时，几何与点选共用的计算不应抛错。 */
import { describe, expect, it } from 'vitest'
import {
  createLinearProjection,
  createResolvedDrawing,
} from '../../__tests__/helpers/drawingTestKit'
import type { DrawingKind } from '../../types'
import { resolveShapeGeometry } from '../base'
import { requireDrawingType } from '../registry'
import type { DrawingProjection } from '../types'

const BLACK = 'rgb(0, 0, 0)'
const THREE = [
  { id: 'a', type: 'point' as const, index: 0, price: 100 },
  { id: 'b', type: 'point' as const, index: 10, price: 200 },
  { id: 'c', type: 'point' as const, index: 10, price: 300 },
]

function withSeries(
  data: ReadonlyArray<{
    timestamp: number
    open: number
    high: number
    low: number
    close: number
    volume: number
  }>,
): DrawingProjection {
  return { ...createLinearProjection(), seriesData: data }
}

describe('其他工具对浏览器 RGB 颜色的审计', () => {
  it.each(['fib-retracement', 'fib-extension', 'fib-extension-trend'] as const)(
    '%s 的背景填充',
    (kind: DrawingKind) => {
      const type = requireDrawingType(kind)
      const params = type.params.defaults()
      const levels = params.levels
      if (!Array.isArray(levels)) throw new Error('档位应为数组')
      const geometry = resolveShapeGeometry(
        type,
        createResolvedDrawing(kind, THREE, {
          ...params,
          background: true,
          levels: levels.map((level: Record<string, unknown>) => ({ ...level, color: BLACK })),
        }),
        createLinearProjection(),
      )
      expect(geometry?.areas?.every((area) => area.style?.fill === '#0000000f')).toBe(true)
    },
  )

  it('多空计划的盈利与亏损区', () => {
    const type = requireDrawingType('position')
    const drawing = createResolvedDrawing(
      'position',
      [
        { id: 'entry', type: 'point', index: 0, price: 100 },
        { id: 'stop', type: 'point', index: 20, price: 95 },
        { id: 'target', type: 'point', index: 10, price: 110 },
      ],
      { ...type.params.defaults(), profitColor: BLACK, lossColor: BLACK },
    )
    const geometry = resolveShapeGeometry(type, drawing, createLinearProjection())
    expect(geometry?.areas?.map((area) => area.style?.fill)).toEqual(['#00000021', '#00000021'])
  })

  it('锚定 VWAP 的带宽', () => {
    const type = requireDrawingType('anchored-vwap')
    const drawing = createResolvedDrawing('anchored-vwap', [THREE[0]!], {
      ...type.params.defaults(),
      bandColor: BLACK,
    })
    const geometry = resolveShapeGeometry(
      type,
      drawing,
      withSeries(
        Array.from({ length: 6 }, (_, i) => ({
          timestamp: i * 1000,
          open: 100 + i,
          high: 102 + i,
          low: 98 + i,
          close: 101 + i,
          volume: 100,
        })),
      ),
    )
    expect(geometry?.areas?.[0]?.style?.fill).toBe('#0000001f')
  })

  it('放大镜选中后的周期标签边框', () => {
    const type = requireDrawingType('magnifier')
    const base = createResolvedDrawing(
      'magnifier',
      [
        { id: 'a', type: 'point', index: 1, price: 40 },
        { id: 'b', type: 'point', index: 8, price: 5 },
      ],
      type.params.defaults(),
    )
    const geometry = resolveShapeGeometry(
      type,
      { ...base, style: { stroke: BLACK } },
      { ...createLinearProjection(), selected: true },
    )
    expect(geometry?.controls).toHaveLength(1)
    expect(geometry?.segments?.slice(4, 8).map((segment) => segment.style?.stroke)).toEqual([
      '#00000047',
      '#00000047',
      '#00000047',
      '#00000047',
    ])
  })

  it('公允价值缺口的淡出填充', () => {
    const type = requireDrawingType('fair-value-gap')
    const drawing = createResolvedDrawing(
      'fair-value-gap',
      [{ id: 'a', type: 'point', index: 1, price: 100 }],
      { ...type.params.defaults(), upColor: BLACK, downColor: BLACK },
    )
    const bars = [
      { timestamp: 0, open: 95, high: 100, low: 90, close: 98, volume: 100 },
      { timestamp: 1000, open: 105, high: 108, low: 102, close: 106, volume: 100 },
      { timestamp: 2000, open: 112, high: 118, low: 110, close: 116, volume: 100 },
      { timestamp: 3000, open: 111, high: 114, low: 99, close: 105, volume: 100 },
    ]
    const geometry = resolveShapeGeometry(type, drawing, withSeries(bars))
    expect(geometry?.areas?.[0]?.style?.fill).toBe('#0000004d')
  })

  it('订单块的淡出填充', () => {
    const type = requireDrawingType('order-block')
    const drawing = createResolvedDrawing(
      'order-block',
      [{ id: 'a', type: 'point', index: 0, price: 100 }],
      { ...type.params.defaults(), upColor: BLACK, downColor: BLACK },
    )
    const bars = [
      { timestamp: 0, open: 110, high: 111, low: 99, close: 100, volume: 100 },
      { timestamp: 1000, open: 115, high: 118, low: 112, close: 116, volume: 100 },
      { timestamp: 2000, open: 105, high: 110, low: 95, close: 98, volume: 100 },
    ]
    const geometry = resolveShapeGeometry(type, drawing, withSeries(bars))
    expect(geometry?.areas?.[0]?.style?.fill).toBe('#0000004d')
  })
})
