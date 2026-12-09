// @vitest-environment jsdom
/**
 * 价格轴手势的分层契约：交互层只交指针增量、锚点与命中的 Pane/轴。
 *
 * 缩放接管、按轴派发与原子提交由 objectAxes 单测覆盖；这里只验证交互层把
 * 滚轮、轴拖动和绘图区纵向拖动分别接到 zoomAxis / panPane 的正确参数上。
 */
import { describe, expect, it, vi } from 'vitest'
import { InteractionController } from '@/core/controller/interaction'

import { createChartStub, createMockInteractionState } from './helpers/interactionTestKit'

/** 轴层与容器同原点：pane 位于 y 0..160，命中点落在轴列内。 */
const AXIS_POINT = { clientX: 50, clientY: 80 } as const

/** 构造手势替身：两个轴命令都只记录调用，不复制轴状态。 */
function mountGestures() {
  const panPane = vi.fn<(paneId: string, deltaY: number) => boolean>(() => true)
  const zoomAxis = vi.fn<(axisId: string, deltaY: number, anchorY?: number) => void>()
  const chart = createChartStub({ dpr: 1, plotWidth: 300, plotHeight: 160, panPane, zoomAxis })
  const state = createMockInteractionState()
  const interaction = new InteractionController(chart as never, state)
  interaction.setViewSnapshot(chart.kernel.viewport.readonly.viewSnapshot.peek())
  return { interaction, state, panPane, zoomAxis }
}

describe('价格轴缩放手势', () => {
  it('轴带移动把命中轴写入交互快照，离开轴带清空', () => {
    const { interaction, state } = mountGestures()

    interaction.onAxisPointerMove({ ...AXIS_POINT, isPrimary: true } as PointerEvent, 'left')
    expect(state.readonly.hoveredAxisId.peek()).toBe('main')

    interaction.onAxisPointerLeave(
      { isPrimary: true, relatedTarget: null } as unknown as PointerEvent,
      'left',
    )
    expect(state.readonly.hoveredAxisId.peek()).toBeNull()
  })

  it.each([
    { name: '归一到拖动像素', deltaY: -50, expected: -5 },
    { name: '超过单次上限截断', deltaY: -10_000, expected: -10 },
  ])('滚轮$name后带锚点交给轴层', ({ deltaY, expected }) => {
    const { interaction, zoomAxis } = mountGestures()
    const wheel = new WheelEvent('wheel', { ...AXIS_POINT, deltaY, cancelable: true })

    interaction.onAxisWheel(wheel)

    // 滚轮增量 ×0.1 折算成拖动像素；锚点取指针在 pane 内的 Y。
    expect(zoomAxis).toHaveBeenCalledWith('main', expected, 80)
    expect(wheel.defaultPrevented).toBe(true)
  })

  it('轴拖动以抓取位置为锚点，按下不写状态，单次增量截断', () => {
    const { interaction, zoomAxis } = mountGestures()
    interaction.onAxisPointerDown({
      ...AXIS_POINT,
      isPrimary: true,
      pointerId: 1,
      pointerType: 'mouse',
    } as PointerEvent)
    expect(zoomAxis).not.toHaveBeenCalled()

    interaction.onAxisPointerMove({
      clientX: AXIS_POINT.clientX,
      clientY: -2000,
      isPrimary: true,
    } as PointerEvent)

    expect(zoomAxis).toHaveBeenCalledWith('main', -100, 80)
  })
})

describe('绘图区纵向拖动', () => {
  it('一次指针位移只调用一次 Pane 级平移，并原样传递像素增量', () => {
    const { interaction, panPane } = mountGestures()
    interaction.onPointerDown({
      clientX: 40,
      clientY: 40,
      isPrimary: true,
      pointerId: 1,
      pointerType: 'mouse',
      timeStamp: 0,
    } as PointerEvent)

    interaction.onPointerMove({ clientX: 40, clientY: 60, isPrimary: true } as PointerEvent)

    expect(panPane).toHaveBeenCalledTimes(1)
    expect(panPane).toHaveBeenCalledWith('main', 20)
  })
})
