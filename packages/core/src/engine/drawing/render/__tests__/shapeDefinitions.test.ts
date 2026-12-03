/** 轮廓类形状的 primitive 输出：填充与描边共用同一份屏幕轮廓。 */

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

/** 统一投影：索引 i → x = i*10 + 20，价格 p → y = 200 - p。 */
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
    toScreen: (anchor) => ({ x: anchor.index * 10 + 20, y: 200 - (anchor.price ?? 0) }),
  }
}

/** 构造指定种类与锚点的已解析图元。 */
function drawing(
  kind: DrawingKind,
  anchors: ResolvedDrawingObject['anchors'],
): ResolvedDrawingObject {
  return {
    id: 'shape',
    kind,
    paneId: 'main',
    visible: true,
    anchors,
    params: {},
    style: { stroke: '#2962ff' },
  }
}

function compute(kind: DrawingKind, value: ResolvedDrawingObject): DrawingGeometry {
  const geometry = registry.compute(value, context())
  if (!geometry) throw new Error(`missing geometry for ${kind}`)
  return geometry
}

const TWO_POINT_ANCHORS: ResolvedDrawingObject['anchors'] = [
  { id: 'a', type: 'point', index: 0, price: 20 },
  { id: 'b', type: 'point', index: 10, price: 120 },
]

const THREE_POINT_ANCHORS: ResolvedDrawingObject['anchors'] = [
  { id: 'a', type: 'point', index: 0, price: 20 },
  { id: 'b', type: 'point', index: 10, price: 120 },
  { id: 'c', type: 'point', index: 5, price: 60 },
]

describe('shape definitions', () => {
  it.each(['triangle', 'ellipse', 'circle', 'rotatedrect'] as const)(
    '%s 输出填充与闭合描边，且两者共用同一轮廓',
    (kind) => {
      const anchors =
        kind === 'triangle' || kind === 'rotatedrect' ? THREE_POINT_ANCHORS : TWO_POINT_ANCHORS
      const geometry = compute(kind, drawing(kind, anchors))
      const area = geometry.primitives.find((primitive) => primitive.kind === 'area')
      const polyline = geometry.primitives.find((primitive) => primitive.kind === 'polyline')
      expect(area?.kind).toBe('area')
      expect(polyline?.kind).toBe('polyline')
      if (area?.kind !== 'area' || polyline?.kind !== 'polyline')
        throw new Error('primitive missing')
      expect(area.labelTarget).toBe('inside')
      expect(polyline.labelTarget).toBeUndefined()
      expect(polyline.closed).toBe(true)
      expect(polyline.points).toEqual(area.points)
    },
  )

  it.each(['arc', 'curve'] as const)('%s 只输出开放描边', (kind) => {
    const geometry = compute(kind, drawing(kind, THREE_POINT_ANCHORS))
    expect(geometry.primitives.some((primitive) => primitive.kind === 'area')).toBe(false)
    const polyline = geometry.primitives.find((primitive) => primitive.kind === 'polyline')
    if (polyline?.kind !== 'polyline') throw new Error('polyline missing')
    expect(polyline.closed).toBe(false)
    expect(polyline.labelTarget).toBe('inside')
    expect(polyline.points.length).toBeGreaterThan(2)
  })

  it('圆弧用拱顶锚点决定拱高', () => {
    const low = compute(
      'arc',
      drawing('arc', [
        { id: 'a', type: 'point', index: 0, price: 100 },
        { id: 'b', type: 'point', index: 10, price: 100 },
        { id: 'c', type: 'point', index: 5, price: 120 },
      ]),
    )
    const high = compute(
      'arc',
      drawing('arc', [
        { id: 'a', type: 'point', index: 0, price: 100 },
        { id: 'b', type: 'point', index: 10, price: 100 },
        { id: 'c', type: 'point', index: 5, price: 180 },
      ]),
    )
    const topOf = (geometry: DrawingGeometry): number => {
      const polyline = geometry.primitives.find((primitive) => primitive.kind === 'polyline')
      if (polyline?.kind !== 'polyline') throw new Error('polyline missing')
      return Math.min(...polyline.points.map((point) => point.y))
    }
    expect(topOf(high)).toBeLessThan(topOf(low))
  })

  it('退化轮廓不产生任何原语', () => {
    const geometry = registry.compute(
      drawing('circle', [
        { id: 'a', type: 'point', index: 0, price: 20 },
        { id: 'b', type: 'point', index: 0, price: 20 },
      ]),
      context(),
    )
    expect(geometry).toBeNull()
  })
})
