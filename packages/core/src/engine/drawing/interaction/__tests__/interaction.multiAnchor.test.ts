/** 多锚点工具的交互与预览：N 次点击完成一笔图元，预览不再借用其他 kind。 */

import { ScaleType } from '@/foundation/types/scaleType.js'
import { describe, expect, it, vi } from 'vitest'
import type { CreateDrawingInput } from '../../model/types.js'
import {
  CONTAINER,
  createDrawingObject,
  createPlacementAdapter,
  pointerDown,
  pointerMove,
} from '../../__tests__/helpers/drawingTestKit'
import { DrawingInteractionController } from '../impl/interaction'

describe('multi-anchor drawing', () => {
  it('每次点击累积一个锚点，达到形状声明数量后一次创建', () => {
    const createDrawing = vi.fn((_input: CreateDrawingInput) =>
      createDrawingObject({ id: 'created' }),
    )
    const adapter = createPlacementAdapter({
      tool: 'elliott-impulse',
      pane: { paneId: 'main', scaleType: ScaleType.Linear, top: 0, height: 100 },
      plotWidth: 100,
      plotHeight: 100,
      document: { createDrawing },
    })
    const controller = new DrawingInteractionController(adapter)

    for (const x of [10, 20, 30, 40]) {
      expect(controller.onPointerDown(pointerDown(x, 50), CONTAINER)).toBe(true)
      expect(createDrawing).not.toHaveBeenCalled()
    }
    expect(controller.getPaintOverlay()[0]?.kind).toBe('elliott-impulse')
    expect(controller.getPaintOverlay()[0]?.anchors).toHaveLength(5)

    controller.onPointerDown(pointerDown(50, 40), CONTAINER)
    expect(createDrawing).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: 'elliott-impulse',
        anchors: expect.arrayContaining([expect.objectContaining({ price: 40 })]),
      }),
    )
    expect(createDrawing.mock.calls[0]?.[0].anchors).toHaveLength(5)
  })

  it('预览保留已落锚点并跟随当前指针，不切换成趋势线', () => {
    const adapter = createPlacementAdapter({
      tool: 'xabcd',
      pane: { paneId: 'main', scaleType: ScaleType.Linear, top: 0, height: 100 },
      plotWidth: 100,
      plotHeight: 100,
    })
    const controller = new DrawingInteractionController(adapter)

    controller.onPointerDown(pointerDown(10, 50), CONTAINER)
    controller.onPointerDown(pointerDown(20, 60), CONTAINER)
    controller.onPointerMove(pointerMove(30, 40), CONTAINER)

    const preview = controller.getPaintOverlay()[0]
    expect(preview?.kind).toBe('xabcd')
    expect(preview?.anchors.map((anchor) => anchor.price)).toEqual([50, 60, 40])
  })
})
