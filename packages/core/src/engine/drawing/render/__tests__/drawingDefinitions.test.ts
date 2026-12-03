/** 核心绘图工具几何测试：形状类输出的 primitive、默认参数与标签。 */

import { drawingAnchorPrice } from '@363045841yyt/klinechart-plot-contracts'
import { describe, expect, it } from 'vitest'
import { DrawingTypeRegistry, registerBuiltinDrawingTypes } from '../../shape/registry'
import type {
  DrawingComputeContext,
  DrawingGeometry,
  DrawingKind,
  ResolvedDrawingObject,
} from '../../types'

const registry = new DrawingTypeRegistry()
registerBuiltinDrawingTypes(registry)

function context(): DrawingComputeContext {
  return {
    pane: { id: 'main', top: 0, height: 400 } as DrawingComputeContext['pane'],
    visibleData: [],
    seriesData: [],
    range: { start: 0, end: 0 },
    kLinePositions: [],
    kLineCenters: [],
    kWidth: 8,
    kGap: 2,
    dpr: 1,
    paneWidth: 800,
    viewport: { scrollLeft: 0, plotWidth: 800, plotHeight: 400 },
    toScreen: (anchor) => ({ x: anchor.index * 10, y: 200 - drawingAnchorPrice(anchor) }),
  }
}

function drawing(kind: DrawingKind): ResolvedDrawingObject {
  return {
    id: 'test',
    kind,
    paneId: 'main',
    visible: true,
    anchors: [
      { id: 'a', type: 'point', index: 2, price: 100 },
      { id: 'b', type: 'point', index: 12, price: 40 },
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
  it('draws seven Fibonacci levels with labels', () => {
    const geometry = compute('fib-retracement', drawing('fib-retracement'))
    expect(geometry.primitives).toHaveLength(14)
    expect(geometry.primitives.filter((primitive) => primitive.kind === 'text')).toHaveLength(7)
  })

  it('draws a rectangle border and translucent fill', () => {
    const geometry = compute('rectangle', rectangleDrawing())
    expect(geometry.primitives.filter((primitive) => primitive.kind === 'line')).toHaveLength(4)
    const area = geometry.primitives.find((primitive) => primitive.kind === 'area')
    expect(area?.style?.fillOpacity).toBe(0.1)
  })

  it('extends Box fill and horizontal edges together without a false viewport border', () => {
    const geometry = compute('rectangle', {
      ...rectangleDrawing(),
      extend: 'right',
      style: { stroke: '#2962ff', fill: '#2962ff80', fillOpacity: 1 },
    })
    const area = geometry.primitives.find((primitive) => primitive.kind === 'area')
    expect(area?.points).toEqual([
      { x: 20, y: 100 },
      { x: 800, y: 100 },
      { x: 800, y: 160 },
      { x: 20, y: 160 },
    ])
    expect(area?.style.fillOpacity).toBe(1)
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

  it('draws an arrow as one dedicated primitive', () => {
    const geometry = compute('arrow', drawing('arrow'))
    expect(geometry.primitives).toEqual([
      expect.objectContaining({ kind: 'arrow', start: { x: 20, y: 100 }, end: { x: 120, y: 160 } }),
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
