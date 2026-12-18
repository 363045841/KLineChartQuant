/**
 * 验证仅选中态文字：帧投影未选中时过滤，选中与预览态保留；命中测试跳过。
 *
 * 用 TrendLineType 的派生形状承载几何，避免依赖具体斐波那契实现。
 */
import { describe, expect, it } from 'vitest'

import { createMockRenderContext } from '@/engine/__tests__/helpers/renderTestKit'
import type { DrawingPrimitive, RenderContext } from '@/foundation/plugin'
import { createSignal } from '@/foundation/reactivity/signal'
import { createDrawingFrame, createDrawingObject } from '../../__tests__/helpers/drawingTestKit'
import { hitGeometry } from '../../interaction/impl/HitTester'
import { DrawingStore } from '../../render/impl/DrawingStore'
import { PREVIEW_ID } from '../../session/impl/DrawingSessionOverlay'
import { TrendLineType } from '../../shape/lines'
import { DrawingTypeRegistry, registerBuiltinDrawingTypes } from '../../shape/registry'
import type { ShapeGeometry, ShapeText } from '../../shape/types'
import type { DrawingObject } from '../../types'
import { projectDrawingsForFrame } from '../impl/frameProjection'

/** 选中态才显示的锚点坐标文字。 */
const SELECTION_ONLY_TEXT: ShapeText = {
  value: '2026-12-07\\n1.2345',
  point: { x: 20, y: 30 },
  align: 'left',
  baseline: 'top',
  selectionOnly: true,
}

/** 验证用形状：只产出 selectionOnly 文字，不产出其它几何。 */
class SelectionOnlyTextType extends TrendLineType {
  override geometry(): ShapeGeometry {
    return { texts: [SELECTION_ONLY_TEXT] }
  }
}

/** 两锚点趋势线图元，帧投影只需要可解析的时间锚点。 */
function createGuideDrawing(id: string): DrawingObject {
  return createDrawingObject({
    id,
    kind: 'trend-line',
    anchors: [
      { id: 'a', time: 1_000, price: 10 },
      { id: 'b', time: 2_000, price: 20 },
    ],
  })
}

/** 最小 RenderContext：两根 K 线、100×100 绘图区。 */
function createContext(): RenderContext {
  return createMockRenderContext({
    data: [
      { timestamp: 1_000, open: 1, high: 2, low: 0, close: 1 },
      { timestamp: 2_000, open: 2, high: 3, low: 1, close: 2 },
    ],
    range: { start: 0, end: 2 },
    kWidth: 18,
    kGap: 2,
    paneWidth: 100,
    kLinePositions: [7, 27],
    kLineCenters: [10, 30],
    viewport: { scrollLeft: 0, plotWidth: 100, plotHeight: 100 },
    pane: { id: 'main', height: 100, yAxis: { priceToY: (price) => 100 - price } },
  })
}

/** 用验证形状替换内置趋势线，跑一次帧投影；预览图元走会话覆盖层。 */
function project(drawing: DrawingObject, selected: boolean): readonly DrawingPrimitive[] {
  const isPreview = drawing.id === PREVIEW_ID
  const store = new DrawingStore({
    drawings$: createSignal<ReadonlyArray<DrawingObject>>(isPreview ? [] : [drawing]),
    selectedDrawingIds$: createSignal<ReadonlyArray<string>>(selected ? [drawing.id] : []),
    getOverlay: () => (isPreview ? [drawing] : []),
  })
  const definitions = new DrawingTypeRegistry()
  registerBuiltinDrawingTypes(definitions)
  definitions.register(new SelectionOnlyTextType())
  return projectDrawingsForFrame(store, definitions, createDrawingFrame(createContext(), [drawing]))
    .primitives
}

/** 取出文字图元。 */
function textPrimitives(primitives: ReadonlyArray<DrawingPrimitive>): DrawingPrimitive[] {
  return primitives.filter((primitive) => primitive.kind === 'text')
}

describe('selectionOnly 文字的帧投影过滤', () => {
  it('未选中时不产出文字图元', () => {
    expect(textPrimitives(project(createGuideDrawing('guide'), false))).toEqual([])
  })

  it('选中时产出文字图元并保留 selectionOnly 标志', () => {
    expect(textPrimitives(project(createGuideDrawing('guide'), true))).toMatchObject([
      { kind: 'text', selectionOnly: true, text: SELECTION_ONLY_TEXT.value },
    ])
  })

  it('创建预览中不受选中态限制', () => {
    expect(textPrimitives(project(createGuideDrawing(PREVIEW_ID), false))).toHaveLength(1)
  })
})

describe('selectionOnly 文字的命中跳过', () => {
  const drawing = createGuideDrawing('guide')
  const hitText: ShapeText = {
    value: '2026-12-07 1.2345',
    point: { x: 40, y: 40 },
    align: 'left',
    baseline: 'top',
  }
  const hitPoint = { x: 40, y: 40 }

  it('普通文字按文字块命中', () => {
    expect(hitGeometry({ texts: [hitText] }, hitPoint, drawing, 300, 200, false)).toBe('body')
  })

  it.each([false, true])('selectionOnly 文字不产生热区（selected=%s）', (selected) => {
    const geometry: ShapeGeometry = { texts: [{ ...hitText, selectionOnly: true }] }
    expect(hitGeometry(geometry, hitPoint, drawing, 300, 200, selected)).toBeNull()
  })
})
