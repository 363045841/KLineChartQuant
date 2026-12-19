/**
 * 仅选中态读数的通道分离：形状只在选中/预览产出 selectionTexts，
 * 帧投影把它们转成图元，命中几何只读 texts 等本体通道。
 */
import { describe, expect, it } from 'vitest'
import { DEFAULT_DRAWING_FONT_SIZE } from '@/foundation/tokens/index.js'
import { createMockRenderContext } from '@/engine/__tests__/helpers/renderTestKit'
import { createSignal } from '@/foundation/reactivity/signal'
import { createDrawingObject, createDrawingFrame } from '../../__tests__/helpers/drawingTestKit'
import { measureTextBlock } from '../impl/labelLayout'
import { hitGeometry } from '../../interaction/impl/HitTester'
import { DrawingStore } from '../../render/impl/DrawingStore'
import { PREVIEW_ID } from '../../session/impl/DrawingSessionOverlay'
import { resolveShapeGeometry } from '../../shape/base'
import {
  DrawingTypeRegistry,
  registerBuiltinDrawingTypes,
  requireDrawingType,
} from '../../shape/registry'
import type { DrawingObject } from '../../types'
import {
  createDrawingProjection,
  createDrawingSeriesSnapshot,
  renderContextDrawingFrame,
} from '../impl/drawingFrame'
import { projectDrawingsForFrame } from '../impl/frameProjection'

/** 两根 K 线的 100×100 绘图区，时间锚点落在索引 0/1。 */
function createContext() {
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

/** 两锚点回撤图元，时间锚点可直接投影到索引。 */
function createFib(id: string): DrawingObject {
  return createDrawingObject({
    id,
    kind: 'fib-retracement',
    anchors: [
      { id: 'a', type: 'point', time: 1_000, price: 10 },
      { id: 'b', type: 'point', time: 2_000, price: 20 },
    ],
  })
}

/** 按选中/预览状态投影一次，返回文字图元内容。 */
function projectTexts(drawing: DrawingObject, selected: boolean): string[] {
  const isPreview = drawing.id === PREVIEW_ID
  const store = new DrawingStore({
    drawings$: createSignal<ReadonlyArray<DrawingObject>>(isPreview ? [] : [drawing]),
    selectedDrawingIds$: createSignal<ReadonlyArray<string>>(selected ? [drawing.id] : []),
    getOverlay: () => (isPreview ? [drawing] : []),
  })
  const definitions = new DrawingTypeRegistry()
  registerBuiltinDrawingTypes(definitions)
  const frameContext = createDrawingFrame(createContext(), [drawing])
  return projectDrawingsForFrame(
    store,
    definitions,
    frameContext,
    createDrawingSeriesSnapshot(frameContext.data),
  )
    .primitives.filter((primitive) => primitive.kind === 'text')
    .map((primitive) => primitive.text)
}

describe('选中态坐标读数', () => {
  it('未选中不产出坐标文字，选中与创建预览各产出两条读数', () => {
    const drawing = createFib('fib')
    expect(projectTexts(drawing, false)).toHaveLength(7)
    expect(projectTexts(drawing, true)).toHaveLength(9)
    expect(projectTexts(createFib(PREVIEW_ID), false)).toHaveLength(9)
  })

  it('selectionTexts 通道不参与命中，普通 texts 通道照常命中', () => {
    const drawing = createFib('fib')
    const context = createContext()
    const frame = renderContextDrawingFrame(context, createDrawingSeriesSnapshot(context.data))
    const resolved = frame.resolveDrawing(drawing)
    const geometry = resolveShapeGeometry(
      requireDrawingType('fib-retracement'),
      resolved,
      createDrawingProjection(frame, frame.axisFor(drawing), { selected: true }),
    )
    if (!geometry?.selectionTexts?.[0]) throw new Error('missing selection text')
    const reading = geometry.selectionTexts[0]
    const textStyle = { ...drawing.style, ...reading.style }
    const fontSize = textStyle.fontSize ?? DEFAULT_DRAWING_FONT_SIZE
    const size = measureTextBlock(
      frame.measureText,
      reading.value.split('\\n'),
      fontSize,
      textStyle,
    )
    const left = reading.align === 'right' ? reading.point.x - size.width : reading.point.x
    const top = reading.baseline === 'bottom' ? reading.point.y - size.height : reading.point.y
    // 指针落在文字块内部但远离锚点；只有 texts 通道应命中本体。
    const pointer = { x: left + size.width - 8, y: top + size.height / 2 }
    expect(
      hitGeometry(
        { selectionTexts: geometry.selectionTexts },
        pointer,
        drawing,
        300,
        200,
        true,
        frame.measureText,
      ),
    ).toBeNull()
    expect(
      hitGeometry(
        { texts: geometry.selectionTexts },
        pointer,
        drawing,
        300,
        200,
        true,
        frame.measureText,
      ),
    ).toBe('body')
  })
})
