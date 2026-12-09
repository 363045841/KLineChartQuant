/**
 * 验证背景填充的指针策略：按下穿透交还图表，悬停与框选只认本体；
 * 背景命中不启动图元拖拽。
 */
import { describe, expect, it, vi } from 'vitest'

import {
  CONTAINER,
  backgroundHit,
  createDrawingObject,
  createSelectionAdapter,
  pointerDown,
  stubDrawingControllerInternals,
} from '../../__tests__/helpers/drawingTestKit'
import { DrawingInteractionController } from '../impl/interaction'

/** 构造持有背景命中的控制器与选择写入探针。 */
function setup(tool: 'cursor' | 'box-select' = 'cursor') {
  const drawing = createDrawingObject({ id: 'filled' })
  const { adapter } = createSelectionAdapter([drawing], { tool })
  const controller = new DrawingInteractionController(adapter)
  const startDrag = vi.fn()
  stubDrawingControllerInternals(controller, {
    hit: backgroundHit(drawing),
    startDrag,
  })
  return { drawing, adapter, controller, startDrag }
}

describe('DrawingInteractionController background fill', () => {
  it('按下背景：清空选择并把事件交还图表', () => {
    const { drawing, adapter, controller, startDrag } = setup()
    adapter.setSelectedDrawingIds([drawing.id])

    expect(controller.onPointerDown(pointerDown(10, 10), CONTAINER)).toBe(false)
    expect(adapter.getSelectedDrawingIds()).toEqual([])
    expect(startDrag).not.toHaveBeenCalled()
  })

  it('悬停背景不返回命中，避免出现移动光标', () => {
    const { controller } = setup()
    expect(controller.getHoveredHit({ clientX: 10, clientY: 10 }, CONTAINER)).toBeNull()
  })

  it('框选工具按背景直接开始框选，不拖动已选图元', () => {
    const { adapter, controller, startDrag } = setup('box-select')
    adapter.setSelectedDrawingIds(['filled'])

    expect(controller.onPointerDown(pointerDown(10, 10), CONTAINER)).toBe(true)
    expect(startDrag).not.toHaveBeenCalled()
  })
})
