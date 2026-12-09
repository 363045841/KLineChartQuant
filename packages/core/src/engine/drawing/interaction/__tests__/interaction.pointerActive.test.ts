/** 绘图交互的指针占用信号：锚点拖拽开始时为 true，结束时回到 false。 */

import { describe, expect, it } from 'vitest'
import {
  CONTAINER,
  bodyHit,
  createDrawingObject,
  createSelectionAdapter,
  pointerDown,
  stubDrawingControllerInternals,
} from '../../__tests__/helpers/drawingTestKit'
import { DrawingInteractionController } from '../impl/interaction'

describe('DrawingInteractionController pointerActive', () => {
  it('tracks an anchor drag session', () => {
    const drawing = createDrawingObject({ id: 'dragged' })
    const { adapter } = createSelectionAdapter([drawing])
    const controller = new DrawingInteractionController(adapter)
    stubDrawingControllerInternals(controller, {
      hit: bodyHit(drawing, { type: 'anchor', index: 0 }, 'default'),
      draggingIds: [drawing.id],
      movedDrawings: [drawing],
    })

    expect(controller.pointerActive.peek()).toBe(false)

    expect(controller.onPointerDown(pointerDown(5, 100), CONTAINER)).toBe(true)
    expect(controller.pointerActive.peek()).toBe(true)

    expect(controller.onPointerUp(pointerDown(5, 100), CONTAINER)).toBe(true)
    expect(controller.pointerActive.peek()).toBe(false)
  })
})
