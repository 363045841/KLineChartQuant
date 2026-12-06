/** 多空计划：entry 与 target 两次点击，stop 由文档派生。 */

import { ScaleType } from '@/foundation/types/scaleType.js'
import { describe, expect, it, vi } from 'vitest'
import {
  CONTAINER,
  createDrawingObject,
  createPlacementAdapter,
  pointerDown,
} from '../../__tests__/helpers/drawingTestKit'
import type { CreateDrawingInput } from '../../model/types.js'
import { DrawingInteractionController } from '../impl/interaction'

describe('position placement', () => {
  it('两次点击提交 entry 与 target，stop 交给形状派生', () => {
    const createDrawing = vi.fn((_input: CreateDrawingInput) =>
      createDrawingObject({ id: 'created' }),
    )
    const adapter = createPlacementAdapter({
      tool: 'position',
      pane: { paneId: 'main', scaleType: ScaleType.Linear, top: 0, height: 100 },
      plotWidth: 100,
      plotHeight: 100,
      document: { createDrawing },
    })
    const controller = new DrawingInteractionController(adapter)

    controller.onPointerDown(pointerDown(10, 90), CONTAINER)
    expect(createDrawing).not.toHaveBeenCalled()
    controller.onPointerDown(pointerDown(30, 95), CONTAINER)

    expect(createDrawing).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: 'position',
        anchors: [
          { timestamp: 10, price: 90 },
          { timestamp: 30, price: 95 },
        ],
      }),
    )
  })
})
