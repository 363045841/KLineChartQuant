/** 核心绘图工具几何测试：形状类输出的 primitive、默认参数与标签。 */

import { drawingAnchorPrice } from '@363045841yyt/klinechart-plot-contracts'
import { describe, expect, it } from 'vitest'
import { createDrawingComputeContext } from '../../__tests__/helpers/drawingTestKit'
import { DrawingTypeRegistry, registerBuiltinDrawingTypes } from '../../shape/registry'
import type { DrawingGeometry, DrawingKind, ResolvedDrawingObject } from '../../types'

const registry = new DrawingTypeRegistry()
registerBuiltinDrawingTypes(registry)

/** 索引 → x = i*10，价格 → y = 200 - price。 */
const context = () =>
  createDrawingComputeContext((anchor) => ({
    x: anchor.index * 10,
    y: 200 - drawingAnchorPrice(anchor),
  }))

function drawing(kind: DrawingKind): ResolvedDrawingObject {
  return {
    id: 'test',
    kind,
    paneId: 'main',
    visible: true,
    anchors: [
      // 锚点时间供选中态坐标文字读取；索引与价格仍决定几何。
      { id: 'a', type: 'point', time: 1_700_000_000_000, index: 2, price: 100 },
      { id: 'b', type: 'point', time: 1_700_000_600_000, index: 12, price: 40 },
    ],
    params: {},
    style: { stroke: '#2962ff' },
  }
}

/** 通过形状注册表计算几何。 */
function compute(kind: DrawingKind, value: ResolvedDrawingObject): DrawingGeometry {
  const geometry = registry.compute(value, context())
  if (!geometry) throw new Error(`missing geometry for ${kind}`)
  return geometry
}

/** 四角矩形夹具：左上、右上、右下、左下，与持久化顺序一致。 */
function rectangleDrawing(overrides: Partial<ResolvedDrawingObject> = {}): ResolvedDrawingObject {
  const anchors = drawing('rectangle').anchors
  const left = anchors[0]!
  const right = anchors[1]!
  const top = Math.max(drawingAnchorPrice(left), drawingAnchorPrice(right))
  const bottom = Math.min(drawingAnchorPrice(left), drawingAnchorPrice(right))
  return {
    ...drawing('rectangle'),
    anchors: [
      { id: left.id, type: 'point', time: left.time, index: left.index, price: top },
      { id: right.id, type: 'point', time: right.time, index: right.index, price: top },
      { id: right.id, type: 'point', time: right.time, index: right.index, price: bottom },
      { id: left.id, type: 'point', time: left.time, index: left.index, price: bottom },
    ],
    ...overrides,
  }
}

describe('builtin drawing shapes', () => {
  it('draws seven Fibonacci levels, six fill bands and always-on anchor guides', () => {
    const geometry = compute('fib-retracement', drawing('fib-retracement'))
    const areas = geometry.primitives.filter((primitive) => primitive.kind === 'area')
    expect(areas).toHaveLength(6)
    expect(areas.every((area) => String(area.style?.fill).endsWith('0f'))).toBe(true)
    const texts = geometry.primitives.filter((primitive) => primitive.kind === 'text')
    // 未选中时只有七条档位读数，坐标读数只在选中/预览产出。
    expect(texts).toHaveLength(7)
    // 12 条线段（7 档位 + A→B 连线 + 2 竖线 + 2 短虚线）+ 7 条文字 + 6 块填充。
    expect(geometry.primitives).toHaveLength(12 + 7 + 6)
  })

  it('adds the two anchor coordinate readings only when the drawing is selected', () => {
    const geometry = registry.compute(drawing('fib-retracement'), {
      ...context(),
      selected: true,
    })
    if (!geometry) throw new Error('missing selected fib geometry')
    const texts = geometry.primitives.filter((primitive) => primitive.kind === 'text')
    expect(texts).toHaveLength(9)
    expect(geometry.primitives).toHaveLength(12 + 9 + 6)
  })

  it('draws a rectangle border and translucent fill', () => {
    const geometry = compute('rectangle', rectangleDrawing())
    expect(geometry.primitives.filter((primitive) => primitive.kind === 'line')).toHaveLength(4)
    const area = geometry.primitives.find((primitive) => primitive.kind === 'area')
    expect(String(area?.style?.fill)).toMatch(/^#2962ff[0-9a-f]{2}$/)
  })

  it('extends Box fill and horizontal edges together without a false viewport border', () => {
    const geometry = compute('rectangle', {
      ...rectangleDrawing(),
      extend: 'right',
      style: { stroke: '#2962ff', fill: '#2962ff80' },
    })
    const area = geometry.primitives.find((primitive) => primitive.kind === 'area')
    expect(area?.points).toEqual([
      { x: 20, y: 100 },
      { x: 800, y: 100 },
      { x: 800, y: 160 },
      { x: 20, y: 160 },
    ])
    expect(area?.style.fill).toBe('#2962ff80')
    const lines = geometry.primitives.filter((primitive) => primitive.kind === 'line')
    expect(lines).toHaveLength(3)
    expect(
      lines
        .filter((primitive) => primitive.a.x === primitive.b.x)
        .map((primitive) => primitive.a.x),
    ).toEqual([20])
  })

  it('renders borderless Box text and single-anchor Label using common text primitives', () => {
    const text = {
      value: 'FVG',
      align: 'center',
      verticalAlign: 'middle',
    } satisfies NonNullable<ResolvedDrawingObject['text']>
    const box = compute('rectangle', {
      ...rectangleDrawing(),
      text,
      style: { stroke: '#123456', strokeWidth: 0, textColor: '#123456', fontSize: 11 },
    })
    expect(box.primitives.map((primitive) => primitive.kind)).toEqual(['area', 'text'])
    expect(box.primitives[1]).toMatchObject({
      point: { x: 70, y: 130 },
      text: 'FVG',
      style: { textColor: '#123456', fontSize: 11 },
    })
    const label = compute('label', {
      ...drawing('label'),
      anchors: [drawing('label').anchors[0]!],
      text,
    })
    expect(label.primitives).toMatchObject([
      { kind: 'text', point: { x: 20, y: 100 }, text: 'FVG' },
    ])
    const shifted = compute('label', {
      ...drawing('label'),
      anchors: [drawing('label').anchors[0]!],
      text: { ...text, offsetY: 8 },
    })
    expect(shifted.primitives).toMatchObject([
      { kind: 'text', point: { x: 20, y: 92 }, text: 'FVG' },
    ])
  })

  it('draws an arrow as a line with an orthogonal arrow field', () => {
    const geometry = compute('arrow', drawing('arrow'))
    expect(geometry.primitives).toEqual([
      expect.objectContaining({
        kind: 'line',
        a: { x: 20, y: 100 },
        b: { x: 120, y: 160 },

      }),
    ])
  })

  it('attaches info-line text to its line for slope-derived rendering', () => {
    const geometry = compute('info-line', drawing('info-line'))
    expect(geometry.primitives).toEqual([
      expect.objectContaining({
        kind: 'line',
        text: expect.objectContaining({ text: expect.any(String) }),
      }),
    ])
  })

  it('fills the disjoint channel in anchor order so the quad does not self-intersect', () => {
    const geometry = compute('disjoint-channel', {
      ...drawing('disjoint-channel'),
      anchors: [
        { id: 'a0', type: 'point', index: 2, price: 100 },
        { id: 'a1', type: 'point', index: 12, price: 140 },
        { id: 'a2', type: 'point', index: 12, price: 20 },
        { id: 'a3', type: 'point', index: 2, price: 60 },
      ],
    })
    const area = geometry.primitives.find((primitive) => primitive.kind === 'area')
    expect(area?.points).toEqual([
      { x: 20, y: 100 },
      { x: 120, y: 60 },
      { x: 120, y: 180 },
      { x: 20, y: 140 },
    ])
  })

  it('draws a dashed midline between the two parallel channel lines without anchor endpoints', () => {
    const geometry = compute('parallel-channel', {
      ...drawing('parallel-channel'),
      anchors: [
        { id: 'a0', type: 'point', index: 2, price: 100 },
        { id: 'a1', type: 'point', index: 12, price: 40 },
        { id: 'a2', type: 'point', index: 2, price: 60 },
        { id: 'a3', type: 'point', index: 12, price: 100 },
      ],
    })
    const lines = geometry.primitives.filter((primitive) => primitive.kind === 'line')
    expect(lines).toHaveLength(3)
    const midline = lines.find((line) => line.style?.strokeStyle === 'dashed')
    expect(midline).toMatchObject({
      a: { x: 20, y: 120 },
      b: { x: 120, y: 130 },
      showEndpoints: false,
    })
  })
})
