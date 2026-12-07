/** 验证绘图落点：出界时贴 Pane 边界继续预览与落点，未来槽位与创建顺序不受影响。 */
import { describe, expect, it, vi } from 'vitest'

import {
  CONTAINER,
  createDrawingAdapter,
  createDrawingObject,
  createPlacementAdapter,
  pointerDown,
  pointerMove,
} from '../../__tests__/helpers/drawingTestKit'
import { drawingKindDefaultStyle } from '../../index'
import { DrawingInteractionController } from '../impl/interaction'

describe('DrawingInteractionController placement', () => {
  it.each(['trend-line', 'parallel-channel'] as const)(
    '%s 首点立即预览，移动只更新跟随点，切换工具清除草稿',
    (tool) => {
      const createDrawing = vi.fn(() => createDrawingObject({ id: 'created' }))
      const requestDraw = vi.fn()
      const adapter = createPlacementAdapter({
        tool,
        pane: { paneId: 'main', top: 0, height: 100, isLogAxis: false },
        plotWidth: 100,
        plotHeight: 100,
        document: { createDrawing },
        session: { requestDraw },
      })
      const controller = new DrawingInteractionController(adapter)

      controller.onPointerDown(pointerDown(20, 30), CONTAINER)
      expect(controller.getPaintOverlay()[0]?.anchors).toMatchObject([
        { time: 20, price: 30 },
        { time: 20, price: 30 },
      ])
      expect(requestDraw).toHaveBeenCalled()
      controller.onPointerMove(pointerMove(80, 50), CONTAINER)
      expect(controller.getPaintOverlay()[0]?.anchors).toMatchObject([
        { time: 20, price: 30 },
        { time: 80, price: 50 },
      ])
      expect(createDrawing).not.toHaveBeenCalled()
      controller.applyToolSession()
      expect(controller.getPaintOverlay()).toEqual([])
    },
  )

  it('magnifier 拖拽成形，纯点击取消', () => {
    const createDrawing = vi.fn((_input: unknown) => createDrawingObject({ id: 'magnifier' }))
    const adapter = createPlacementAdapter({
      tool: 'magnifier',
      pane: { paneId: 'main', top: 0, height: 100, isLogAxis: false },
      plotWidth: 100,
      plotHeight: 100,
      document: { createDrawing },
    })
    const controller = new DrawingInteractionController(adapter)

    // 按下即进入拖拽放置：尚未提交，也不产生锚点累积。
    controller.onPointerDown(pointerDown(20, 30), CONTAINER)
    expect(createDrawing).not.toHaveBeenCalled()
    expect(controller.getPaintOverlay()).toEqual([])

    controller.onPointerMove(pointerMove(80, 50), CONTAINER)
    expect(controller.getPaintOverlay()[0]).toMatchObject({
      kind: 'magnifier',
      anchors: [
        { time: 20, price: 30 },
        { time: 80, price: 50 },
      ],
    })

    expect(controller.onPointerUp(pointerMove(80, 50), CONTAINER)).toBe(true)
    expect(createDrawing).toHaveBeenCalledTimes(1)
    expect(createDrawing.mock.calls[0]?.[0]).toMatchObject({
      kind: 'magnifier',
      paneId: 'main',
      anchors: [
        { timestamp: 20, price: 30 },
        { timestamp: 80, price: 50 },
      ],
    })
    expect(controller.getPaintOverlay()).toEqual([])
  })

  it('magnifier 未越过阈值时取消放置并保留工具', () => {
    const createDrawing = vi.fn(() => createDrawingObject({ id: 'magnifier' }))
    const adapter = createPlacementAdapter({
      tool: 'magnifier',
      pane: { paneId: 'main', top: 0, height: 100, isLogAxis: false },
      plotWidth: 100,
      plotHeight: 100,
      document: { createDrawing },
    })
    const controller = new DrawingInteractionController(adapter)

    controller.onPointerDown(pointerDown(20, 30), CONTAINER)
    controller.onPointerUp(pointerMove(22, 31), CONTAINER)
    expect(createDrawing).not.toHaveBeenCalled()
    expect(controller.getPaintOverlay()).toEqual([])
    expect(adapter.getDrawingToolId()).toBe('magnifier')
  })

  it('clamps regression preview and confirmed endpoints to the last candle', () => {
    const createDrawing = vi.fn(() => createDrawingObject({ id: 'regression' }))
    const adapter = createDrawingAdapter({
      document: { getDrawingToolId: () => 'regression-channel', createDrawing },
    })
    const controller = new DrawingInteractionController(adapter)
    controller.onPointerDown(pointerDown(5, 100), CONTAINER)

    // 包含绘图区右侧和轴区：进行中的预览始终贴在已有数据末端。
    for (const x of [95, 350]) {
      expect(controller.onPointerMove(pointerMove(x, 80), CONTAINER)).toBe(true)
      const preview = controller.getPaintOverlay()[0]
      expect(preview?.anchors.map((anchor) => anchor.time)).toEqual([500, 1_500])
    }

    controller.onPointerDown(pointerDown(95, 80), CONTAINER)
    expect(createDrawing).toHaveBeenCalledWith({
      kind: 'regression-channel',
      paneId: 'main',
      anchors: [
        { timestamp: 500, price: 100 },
        { timestamp: 1_500, price: 120 },
      ],
      style: drawingKindDefaultStyle('regression-channel'),
    })
  })

  it('通过公开坐标服务在右侧空白区创建绝对时间锚点', () => {
    const createdDrawing = createDrawingObject({ id: 'future-line' })
    const createDrawing = vi.fn(() => createdDrawing)
    const adapter = createDrawingAdapter({
      document: {
        getDrawingToolId: () => 'vertical-line',
        createDrawing,
        setDrawingToolId: vi.fn(),
      },
    })
    const controller = new DrawingInteractionController(adapter)

    expect(controller.onPointerDown(pointerDown(55, 10), CONTAINER)).toBe(true)
    expect(createDrawing).toHaveBeenCalledWith({
      kind: 'vertical-line',
      paneId: 'main',
      anchors: [{ timestamp: 3000 }],
      style: drawingKindDefaultStyle('vertical-line'),
    })
  })

  it('resets the tool before creating so the new selection is not cleared', () => {
    const createdDrawing = createDrawingObject({ id: 'created' })
    const calls: string[] = []
    const adapter = createPlacementAdapter({
      tool: 'vertical-line',
      pane: { paneId: 'main', top: 0, height: 100, isLogAxis: false },
      plotWidth: 100,
      plotHeight: 100,
      document: {
        createDrawing: vi.fn(() => {
          calls.push('createDrawing')
          return createdDrawing
        }),
        setDrawingToolId: vi.fn(() => {
          calls.push('setDrawingToolId')
        }),
      },
    })
    const controller = new DrawingInteractionController(adapter)

    expect(controller.onPointerDown(pointerDown(10, 10), CONTAINER)).toBe(true)
    // 切换工具会清空选中，必须发生在创建（原子选中新图元）之前。
    expect(calls).toEqual(['setDrawingToolId', 'createDrawing'])
  })

  it('keeps a single-anchor tool active for consecutive drawings', () => {
    const createDrawing = vi.fn(() => createDrawingObject({ id: 'created' }))
    const setDrawingToolId = vi.fn()
    const adapter = createPlacementAdapter({
      tool: 'vertical-line',
      pane: { paneId: 'main', top: 0, height: 100, isLogAxis: false },
      plotWidth: 100,
      plotHeight: 100,
      document: { createDrawing, setDrawingToolId },
    })
    const controller = new DrawingInteractionController(adapter)
    controller.setContinuousDrawing(true)

    controller.onPointerMove(pointerMove(10, 10), CONTAINER)
    expect(controller.getPaintOverlay()).toHaveLength(1)
    controller.onPointerDown(pointerDown(10, 10), CONTAINER)
    expect(controller.getPaintOverlay()).toHaveLength(0)
    controller.onPointerDown(pointerDown(20, 20), CONTAINER)
    expect(createDrawing).toHaveBeenCalledTimes(2)
    expect(setDrawingToolId).not.toHaveBeenCalled()

    controller.setContinuousDrawing(false)
    controller.onPointerDown(pointerDown(30, 30), CONTAINER)
    expect(setDrawingToolId).toHaveBeenCalledWith('cursor')
  })

  it('starts a fresh anchor group after completing a drawing in continuous mode', () => {
    const createDrawing = vi.fn(() => createDrawingObject({ id: 'created' }))
    const setDrawingToolId = vi.fn()
    const adapter = createPlacementAdapter({
      tool: 'trend-line',
      pane: { paneId: 'main', top: 0, height: 100, isLogAxis: false },
      plotWidth: 100,
      plotHeight: 100,
      document: { createDrawing, setDrawingToolId },
    })
    const controller = new DrawingInteractionController(adapter)
    controller.setContinuousDrawing(true)

    controller.onPointerDown(pointerDown(10, 10), CONTAINER)
    controller.onPointerMove(pointerMove(20, 20), CONTAINER)
    controller.onPointerDown(pointerDown(20, 20), CONTAINER)
    expect(controller.getPaintOverlay()).toHaveLength(0)
    controller.onPointerDown(pointerDown(30, 30), CONTAINER)
    expect(createDrawing).toHaveBeenCalledTimes(1)
    controller.onPointerDown(pointerDown(40, 40), CONTAINER)
    expect(createDrawing).toHaveBeenCalledTimes(2)
    expect(createDrawing).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        anchors: [expect.objectContaining({ price: 30 }), expect.objectContaining({ price: 40 })],
      }),
    )
    expect(setDrawingToolId).not.toHaveBeenCalled()
  })

  it('出界后在同一 Pane 边界预览并提交完整锚点', () => {
    const createDrawing = vi.fn(() => createDrawingObject({ id: 'created' }))
    const adapter = createPlacementAdapter({
      tool: 'trend-line',
      pane: { paneId: 'main', top: 0, height: 60, isLogAxis: false },
      plotWidth: 100,
      plotHeight: 100,
      document: { createDrawing, setDrawingToolId: vi.fn() },
    })
    const controller = new DrawingInteractionController(adapter)

    // 第一锚点落在 Pane 内，进入双锚点累积态。
    expect(controller.onPointerDown(pointerDown(20, 30), CONTAINER)).toBe(true)

    // 指针移出绘图区：预览保留，第二锚点贴到 Pane 下边界（价格 60）。
    expect(controller.onPointerMove(pointerMove(80, 250), CONTAINER)).toBe(true)
    const overlay = controller.getPaintOverlay()
    expect(overlay).toHaveLength(1)
    expect(overlay[0]!.anchors).toMatchObject([
      { time: 20, price: 30 },
      { time: 80, price: 60 },
    ])
    expect(controller.onPointerDown(pointerDown(80, 250), CONTAINER)).toBe(true)
    expect(createDrawing).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: 'trend-line',
        paneId: 'main',
        anchors: [
          expect.objectContaining({ timestamp: 20, price: 30 }),
          expect.objectContaining({ timestamp: 80, price: 60 }),
        ],
      }),
    )
  })
})

describe('DrawingInteractionController horizontal anchors', () => {
  it('水平线只保存价格', () => {
    const createdDrawing = createDrawingObject({ id: 'horizontal-line' })
    const createDrawing = vi.fn(() => createdDrawing)
    const adapter = createPlacementAdapter({
      tool: 'horizontal-line',
      pane: { paneId: 'main', top: 0, height: 100, isLogAxis: false },
      plotWidth: 100,
      plotHeight: 100,
      document: { createDrawing, setDrawingToolId: vi.fn() },
    })
    const controller = new DrawingInteractionController(adapter)

    expect(controller.onPointerDown(pointerDown(10, 10), CONTAINER)).toBe(true)
    expect(createDrawing).toHaveBeenCalledWith({
      kind: 'horizontal-line',
      paneId: 'main',
      anchors: [{ price: 10 }],
      style: drawingKindDefaultStyle('horizontal-line'),
    })
  })
})
