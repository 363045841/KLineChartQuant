// 交互控制中心

import { pointInRect, rectFromPoints } from '../../foundation/geometry/index.js'
import { batch } from '../../foundation/reactivity/signal.js'
import { createSeriesTimeProjection, resolveSeriesInterval } from '../../foundation/time/index.js'
import { isTimeShareDataView } from '../../foundation/types/chartView.js'
import type { KLineData } from '../../foundation/types/price.js'
import { isOnRightHalf } from '../../foundation/utils/viewportSide.js'
import type { Chart } from '../chart/index.js'
import type { AxisSide } from '../pane/axisGroups.js'
import { UpdateLevel } from '../pane/index.js'
import type { PaneBoundaryResizeSession } from '../pane/types.js'
import { CANDLE_LAYER_ID } from '../renderers/rendererIds.js'
import type { ScaleXSnapshot } from '../scale/index.js'
import type {
  CrosshairLock,
  InteractionSnapshot,
  InteractionStateModule,
} from '../state/interactionState.js'
import { PinchTracker } from './pinchTracker.js'
import { computeTooltipPosition, type TooltipPositionMode } from './tooltipPosition.js'

/** 滚轮行/页增量换算到像素时使用的行高。 */
const AXIS_WHEEL_PIXELS_PER_LINE = 16
/** 单次轴缩放手势的像素上限，避免一帧超大位移把跨度甩飞。 */
const AXIS_ZOOM_MAX_PIXELS = 100
/** 一格滚轮约等于 10px 轴拖动：滚轮是离散档位，先换算成拖动像素再统一交给轴层。 */
const AXIS_WHEEL_PIXELS_TO_DRAG = 0.1

/** 轴缩放手势的单次像素增量：滚轮与拖动共用同一上限。 */
function clampAxisZoomPixels(pixels: number): number {
  return Math.max(-AXIS_ZOOM_MAX_PIXELS, Math.min(AXIS_ZOOM_MAX_PIXELS, pixels))
}

interface PointerLocation {
  mouseX: number
  mouseY: number
}

/** 悬停上下文 — 由 resolveHoverContext 创建，传递给后续所有子步骤 */
interface HoverContext {
  mouseX: number
  mouseY: number
  plotWidth: number
  plotHeight: number
  viewWidth: number
  viewHeight: number
  scrollLeft: number
  dpr: number
  worldX: number
}

/** 最近邻 K 线 bar — 由 findNearestBar 返回 */
interface NearestBar {
  localIdx: number
  globalIdx: number
  kLineStartX: number
  widthLogical: number
}

export type { InteractionSnapshot }

/**
 * 交互控制器，处理拖拽滚动、缩放、十字线 hover 等交互逻辑
 */
export class InteractionController {
  private chart: Chart
  private _state: InteractionStateModule

  // ── Plain fields (kept — internal event processing only, not exposed) ──
  private dragStartX = 0
  private scrollStartX = 0
  private panSamples: Array<{ scroll: number; time: number }> = []
  private inertiaFrame: number | null = null
  private dragStartY = 0
  /** maxScrollLeft at drag start, cached to prevent jumps when scrollWidth grows mid-drag */
  private activePaneIdOnDrag: string | null = null
  private activeAxisIdOnDrag: string | null = null
  private scaleAnchorYOnDrag: number | null = null
  private separatorResizeSession: PaneBoundaryResizeSession | null = null
  /** 当前由本控制器拥有的拖拽指针。手势结束不能依赖元素边界事件。 */
  private activePointerId: number | null = null
  private pointerCaptureElement: HTMLElement | null = null
  private isTouchSession = false
  private exploreMode = true
  private touchStartTime = 0
  private touchStartX = 0
  private touchStartY = 0
  private pinchTracker = new PinchTracker()
  private lastClientPos: { x: number; y: number } | null = null
  /**
   * 空闲 hover 是否有未推导的指针输入。
   * pointermove 只置位；flushPendingHover 每帧最多推导一次并写 kernel。
   */
  private hoverFlushPending = false
  /**
   * 本帧封存的 K 线几何（非 kernel signal，避免每帧广播大数组）。
   * 仅 InteractionController hover 读取；绘制走 ChartRenderer FrameContext。
   */
  private frameView: ScaleXSnapshot | null = null
  private lastHoverRenderKey = ''
  private tooltipAdaptiveLock: 'top-left' | 'top-right' | null = null
  tooltipSize: { width: number; height: number } = { width: 220, height: 180 }

  private get tooltipPositionMode(): TooltipPositionMode {
    return this.chart.kernel.settings.readonly.settings.peek().tooltipPosition === 'adaptive'
      ? 'adaptive'
      : 'crosshair'
  }

  /** 触屏长按判定时间 (ms) */
  private static readonly LONG_PRESS_MS = 400

  // ── Getters delegate to kernel module ──
  get crosshairPos(): { x: number; y: number } | null {
    return this._state.readonly.crosshairPos.peek()
  }
  get crosshairPrice(): number | null {
    return this._state.readonly.crosshairPrice.peek()
  }
  get hoveredIndex(): number | null {
    return this._state.readonly.hoveredIndex.peek()
  }
  get activePaneId(): string | null {
    return this._state.readonly.activePaneId.peek()
  }
  get tooltipPos(): { x: number; y: number } {
    return this._state.readonly.tooltipPos.peek()
  }
  get crosshairIndex(): number | null {
    return this._state.readonly.crosshairIndex.peek()
  }
  get crosshairLock(): CrosshairLock | null {
    return this._state.readonly.crosshairLock.peek()
  }

  constructor(chart: Chart, state: InteractionStateModule) {
    this.chart = chart
    this._state = state
    this.setupPinchZoom()
  }

  private setupPinchZoom(): void {
    this.pinchTracker.setOnPinchZoom((delta, centerClientX) => {
      const container = this.chart.getDom().container
      if (!container) return
      const rect = container.getBoundingClientRect()
      const centerX = centerClientX - rect.left
      this.chart.handlePinchZoom(delta, centerX)
    })
  }

  /** Clear the pointer session's pinned corner when the positioning preference changes. */
  resetTooltipPlacement(): void {
    this.tooltipAdaptiveLock = null
  }

  isPointerDown(): boolean {
    return (
      this._state.readonly.isDragging.peek() ||
      this.pinchTracker.getPointerCount() > 0 ||
      this.inertiaFrame !== null
    )
  }

  /** 新输入、视图重置及销毁时立即取消惯性。 */
  stopInertia(): void {
    const wasActive = this.inertiaFrame !== null
    if (this.inertiaFrame !== null) cancelAnimationFrame(this.inertiaFrame)
    this.inertiaFrame = null
    this.panSamples = []
    // 惯性也属于持续交互；结束后让统一轴宽提交入口释放保留的宽度。
    if (wasActive) this.chart.scheduleDraw(UpdateLevel.Overlay)
  }

  private samplePan(time: number): void {
    const scroll = this.chart.kernel.viewport.readonly.scroll.peek()
    if (scroll === null) return
    this.panSamples.push({ scroll, time })
    while (this.panSamples.length > 2 && this.panSamples[1]!.time <= time - 100) {
      this.panSamples.shift()
    }
  }

  private startInertia(releaseTime: number): boolean {
    const first = this.panSamples[0]
    const last = this.panSamples.at(-1)
    if (!first || !last || releaseTime - last.time >= 100) return false
    const elapsed = releaseTime - first.time
    if (elapsed <= 0) return false
    let velocity = Math.max(-3, Math.min(3, (last.scroll - first.scroll) / elapsed))
    if (Math.abs(velocity) < 0.15) return false

    const initialView = this.chart.kernel.viewport.readonly.viewSnapshot.peek()
    if (!initialView?.capabilities.allowPan) return false
    let position = initialView.scroll
    let expectedScroll = initialView.scroll
    let lastTime = performance.now()
    const finish = () => {
      this.stopInertia()
      if (!this.isTouchSession && this.lastClientPos) this.queueHoverFlush()
      this.chart.finishNavigation()
    }
    const advance = (time: number) => {
      const view = this.chart.kernel.viewport.readonly.viewSnapshot.peek()
      const dpr = this.chart.getCurrentDpr()
      // 切换视图、缩放、测量失效或外部导航后不再使用旧的运动轨迹。
      if (
        !view?.capabilities.allowPan ||
        dpr === null ||
        view.view !== initialView.view ||
        view.grid.step !== initialView.grid.step ||
        view.scroll !== expectedScroll
      ) {
        finish()
        return
      }
      const dt = Math.max(0, time - lastTime)
      lastTime = time
      const decay = Math.exp(-dt / 240)
      position += velocity * 240 * (1 - decay)
      velocity *= decay
      const { min, max } = view.scrollBounds
      const bounded = Math.max(min, Math.min(max, position))
      const aligned = Math.max(min, Math.min(max, Math.round(bounded * dpr) / dpr))
      if (this.chart.panTo(aligned)) {
        this.clearHover(true)
      }
      const nextScroll = this.chart.kernel.viewport.readonly.scroll.peek()
      if (nextScroll === null) {
        finish()
        return
      }
      expectedScroll = nextScroll
      if (bounded !== position || Math.abs(velocity) < 0.02) {
        finish()
        return
      }
      this.inertiaFrame = requestAnimationFrame(advance)
    }
    this.clearHover(true)
    this.inertiaFrame = requestAnimationFrame(advance)
    return true
  }

  private getHoverRenderKey(): string {
    const dpr = this.chart.getCurrentDpr()
    const crosshairX =
      this.crosshairPos && dpr !== null ? Math.round(this.crosshairPos.x * dpr) : 'n'
    const crosshairY =
      this.crosshairPos && dpr !== null ? Math.round(this.crosshairPos.y * dpr) : 'n'
    return [
      this.crosshairIndex ?? 'n',
      this.hoveredIndex ?? 'n',
      this.activePaneId ?? 'n',
      this._state.readonly.hoveredAxisId.peek() ?? 'n',
      this._state.readonly.hoveredSeparatorUpperPaneId.peek() ?? 'n',
      crosshairX,
      crosshairY,
    ].join('|')
  }

  /**
   * [触屏]:处理 Pointer 按下事件
   * @param e PointerEvent
   */
  onPointerDown(e: PointerEvent) {
    this.stopInertia()
    this.isTouchSession = e.pointerType === 'touch'
    if (this.pinchTracker.handlePointerDown(e, this.isTouchSession)) {
      // 保留首指的 capture；第二指也需 capture，离开容器后仍能收到最后的 pointerup。
      this.endDragSession(false)
      try {
        this.chart.getDom().container?.setPointerCapture(e.pointerId)
      } catch {
        // 不支持 capture 的宿主继续依赖 pointerup / pointercancel。
      }
      return
    }

    // 单指操作（需要是主指针且不在捏合中，且不是捏合后的残余手指）
    if (e.isPrimary === false || this.pinchTracker.getIsPinching()) return
    if (this.pinchTracker.getPointerCount() > 1) return

    const location = this.getPlotPointerLocation(e.clientX, e.clientY)
    if (!location) return

    const { mouseY } = location

    const separatorUpperPaneId = this.hitTestPaneSeparator(mouseY)
    const resizeSession = separatorUpperPaneId
      ? this.chart.panes.beginBoundaryResize(separatorUpperPaneId)
      : null
    if (resizeSession) {
      if (!this._state.actions.beginDrag('resize-separator')) return
      this.capturePointer(e, this.chart.getDom().container)
      this.dragStartY = e.clientY
      this.separatorResizeSession = resizeSession
      this._state.actions.setSeparatorHover(separatorUpperPaneId)
      this.clearHover(true)
      this.chart.scheduleDraw()
      return
    }

    // 分时模式下禁止拖拽平移
    if (!this.chart.kernel.mode.readonly.interactionCapabilities.peek().allowPan) {
      this.clearHover()
      this.chart.scheduleDraw()
      return
    }

    const pane = this.getPaneByY(mouseY)
    const scroll = this.chart.kernel.viewport.readonly.scroll.peek()
    if (scroll === null || !this._state.actions.beginDrag('pan')) return
    this.touchStartTime = Date.now()
    this.touchStartX = e.clientX
    this.touchStartY = e.clientY
    // 触屏始终以 pan 模式开始，长按后才切换为 explore
    this.dragStartX = e.clientX
    this.dragStartY = e.clientY
    this.scrollStartX = scroll
    this.samplePan(e.timeStamp ?? performance.now())
    this.capturePointer(e, this.chart.getDom().container)
    this.activePaneIdOnDrag = pane?.id || null

    this.chart.scheduleDraw()
  }

  /**
   * 设置 tooltip 尺寸
   * @param size 宽高对象
   */
  setTooltipSize(size: { width: number; height: number }) {
    this.tooltipSize = size
  }

  /**
   * 处理 Pointer 抬起事件
   * @param e PointerEvent
   */
  onPointerUp(e: PointerEvent) {
    this.pinchTracker.handlePointerUp(e)
    if (e.isPrimary === false || !this.isActivePointer(e)) return
    const wasPanning = this._state.readonly.dragMode.peek() === 'pan'
    const wasExploring = this._state.readonly.dragMode.peek() === 'explore'

    if (this.isTouchSession) {
      if (wasExploring) {
        // 长按触发了 explore → 保持十字线
        this.exploreMode = true
        this.updatePlotHoverFromPoint(e.clientX, e.clientY)
        this.chart.scheduleDraw()
      } else if (wasPanning) {
        // 有实际滑动 → 下次支持长按
        this.exploreMode = true
      } else {
        // 既未触发 explore 也未滑动
        const elapsed = Date.now() - this.touchStartTime
        const dx = e.clientX - this.touchStartX
        const dy = e.clientY - this.touchStartY
        if (
          elapsed < InteractionController.LONG_PRESS_MS &&
          Math.abs(dx) < 10 &&
          Math.abs(dy) < 10
        ) {
          // 快速点击 → 锁定滚动模式，下次触摸不触发长按
          this.exploreMode = false
          this.clearHover()
          this.chart.scheduleDraw()
        } else {
          this.exploreMode = true
        }
      }
    }

    const inertiaStarted = wasPanning && this.startInertia(e.timeStamp ?? performance.now())
    this.endDragSession()
    // 鼠标平移结束后按当前指针位置恢复 hover；触屏由 explore 模式单独控制。
    if (wasPanning && !this.isTouchSession && !inertiaStarted) {
      this.queueHoverFlush()
    }
  }

  /**
   * 处理 Pointer 离开事件
   * @param e PointerEvent
   */
  onPointerLeave(e: PointerEvent) {
    if (e.isPrimary === false) return

    // 容器尺寸或相邻轴宽度变化也可能触发 pointerleave。拖拽会话由
    // pointerup / pointercancel / lostpointercapture 终止，不能由边界事件终止。
    if (this._state.readonly.isDragging.peek()) return

    this.tooltipAdaptiveLock = null
    this.clearSeparatorState()
    if (!this.isTouchSession) {
      // 取消已排队 hover，避免后续帧用 lastClientPos 把十字线刷回来
      this.hoverFlushPending = false
      this.lastClientPos = null
      this.clearHover()
      this.chart.scheduleDraw()
    }
    this.isTouchSession = false
  }

  /** 浏览器取消指针流（例如系统手势接管）时，明确终止当前拖拽。 */
  onPointerCancel(e: PointerEvent) {
    this.pinchTracker.handlePointerUp(e)
    if (e.isPrimary === false || !this.isActivePointer(e)) return
    this.stopInertia()
    this.endDragSession()
    this.clearHover()
    this.chart.scheduleDraw()
    this.isTouchSession = false
  }

  /** capture 被浏览器或宿主释放时，不能再继续依据后续 move 推导拖拽。 */
  onLostPointerCapture(e: PointerEvent) {
    // 正常松手主动释放 capture 不应取消刚启动的惯性。
    if (this.activePointerId === null) return
    if (!this.isActivePointer(e)) return
    this.stopInertia()
    this.endDragSession(false)
    this.clearHover()
    this.chart.scheduleDraw()
    this.isTouchSession = false
  }

  /** 处理滚动事件 */
  onScroll(options: { scheduleDraw?: boolean } = {}) {
    this.frameView = null
    this.hoverFlushPending = false
    this.clearHover()
    if (options.scheduleDraw !== false) {
      this.chart.scheduleDraw()
    }
  }

  /**
   * 处理 Pointer 移动事件（支持鼠标和触屏）
   * @param e PointerEvent
   */
  onPointerMove(e: PointerEvent) {
    this.lastClientPos = { x: e.clientX, y: e.clientY }

    if (this.pinchTracker.handlePointerMove(e)) return

    if (!e.isPrimary) return

    if (e.pointerType === 'touch') {
      this.isTouchSession = true
    }

    if (this._state.readonly.isDragging.peek()) {
      if (this._state.readonly.dragMode.peek() === 'resize-separator') {
        const deltaY = e.clientY - this.dragStartY
        this.separatorResizeSession?.resize(deltaY)
        return
      }

      // 触屏：长按达到阈值后从 pan 切换到 explore
      if (
        this.isTouchSession &&
        this._state.readonly.dragMode.peek() === 'pan' &&
        this.exploreMode
      ) {
        const elapsed = Date.now() - this.touchStartTime
        const dx = Math.abs(e.clientX - this.touchStartX)
        const dy = Math.abs(e.clientY - this.touchStartY)
        if (elapsed >= InteractionController.LONG_PRESS_MS && dx < 10 && dy < 10) {
          this._state.actions.transitionDragMode('explore')
          this.queueHoverFlush()
          return
        }
      }

      if (this._state.readonly.dragMode.peek() === 'explore') {
        // explore 跟手：仍走 pending，由本帧 flush 推导（与空闲 hover 同路径）
        this.queueHoverFlush()
        return
      }

      if (this._state.readonly.dragMode.peek() === 'pan') {
        const deltaX = this.dragStartX - e.clientX
        const dpr = this.chart.getCurrentDpr()
        if (dpr === null) return
        const logical = this.scrollStartX + deltaX
        if (this.chart.panTo(Math.round(logical * dpr) / dpr)) {
          // 平移期间隐藏十字线与 tooltip，但保留取值索引，Legend 数值不随视口变化。
          this.clearHover(true)
          // 程序化滚动不再依赖原生 scroll 回调驱动重绘；统一交给 ChartRenderer 帧事务。
        }
        this.samplePan(e.timeStamp ?? performance.now())

        const deltaY = e.clientY - this.dragStartY
        this.dragStartY = e.clientY
        // 纵向平移由轴层按 Pane 原子完成：交互层只交像素增量，不解析轴也不碰范围状态。
        if (deltaY !== 0 && this.activePaneIdOnDrag) {
          if (this.chart.axes.panPane(this.activePaneIdOnDrag, deltaY)) this.clearHover(true)
        }
      }
      return
    }

    // 空闲 hover：只记录指针，不写 crosshair/tooltip Signal
    this.queueHoverFlush()
  }

  /**
   * 标记有待推导的 hover 输入，并申请 Overlay 帧。
   * 真正的 updatePlotHoverFromPoint 在 flushPendingHover 中执行。
   */
  private queueHoverFlush(): void {
    this.hoverFlushPending = true
    this.chart.scheduleDraw(UpdateLevel.Overlay)
  }

  /**
   * 标记指针派生态待重算，供 Chart 在帧几何变化（如容器尺寸变化）后调用。
   * 由下一个 flushPendingHover 用缓存的指针位置重算，避免光标陈旧到下一次指针移动。
   */
  invalidateHover(): void {
    if (!this.lastClientPos || this._state.readonly.isDragging.peek()) return
    this.hoverFlushPending = true
  }

  /**
   * 将 pending 指针推导为 crosshair/hover/tooltip 与绘图悬停目标并写入 kernel。
   * ChartRenderer 在 seal 几何之后、paint 之前调用，保证与本帧几何同代。
   * 无 pending 时为 no-op。
   */
  flushPendingHover(): void {
    if (this.inertiaFrame !== null) return
    if (!this.hoverFlushPending) return
    this.hoverFlushPending = false
    if (!this.lastClientPos) return

    const { x, y } = this.lastClientPos
    // 指针派生态一次通知：先算绘图悬停目标，再算 plot hover（后者可能清空悬停，连带清掉绘图悬停）
    batch(() => {
      this.chart.updateDrawingHover(x, y)
      this.updatePlotHoverFromPoint(x, y)
    })
    const hoverRenderKey = this.getHoverRenderKey()
    if (hoverRenderKey !== this.lastHoverRenderKey) {
      this.lastHoverRenderKey = hoverRenderKey
    }
  }

  /** 帧事务在跳帧前检查是否需要推导指针位置。 */
  hasPendingHover(): boolean {
    return this.hoverFlushPending
  }

  /**
   * 封存本帧 K 线几何到 controller 私有字段（非 kernel signal）。
   * ChartRenderer 在 paint 前调用；引用未变则跳过 hover 重算。
   *
   * @param positions K 线起始 x 坐标数组
   * @param visibleRange 与 positions 同代的可见区间（start 已 clamp 到 >=0）
   * @param kWidthPx K 线宽度（物理像素）
   * @param centers K 线中心 x 坐标数组
   */
  setViewSnapshot(snapshot: ScaleXSnapshot) {
    const unchanged = this.frameView === snapshot
    this.frameView = snapshot

    // 几何变化时标记 hover 待刷新；由 flushPendingHover 与 paint 同帧完成
    if (!unchanged && this.lastClientPos && !this.isPointerDown()) {
      this.hoverFlushPending = true
      this.flushPendingHover()
    }
  }

  /** K 线按无界槽位投影，分时按封存的交易中心投影。 */
  getXAtLogicalIndex(index: number): number | null {
    if (!Number.isInteger(index)) return null
    const view = this.chart.kernel.viewport.readonly.viewSnapshot.peek()
    if (!view) return null
    const world = view.worldAtIndex(index)
    return world === null ? null : world - view.scroll
  }

  /** K 线直接求解指针槽位，分时按交易数据中心查找索引。 */
  getLogicalIndexAtScreenX(screenX: number): number | null {
    const view = this.chart.kernel.viewport.readonly.viewSnapshot.peek()
    if (!view) return null
    return view.indexAtWorld(screenX + view.scroll)
  }

  /** 将价格轴滚轮增量归一到拖动像素，以鼠标所在 pane 价位为锚点缩放。 */
  onAxisWheel(e: WheelEvent, side: AxisSide = 'right'): void {
    if (this.isPointerDown() || !Number.isFinite(e.deltaY) || e.deltaY === 0) return
    const { mouseX, mouseY } = this.getAxisPointerLocation(e.clientX, e.clientY, side)
    const pane = this.getPaneByY(mouseY)
    if (!pane?.capabilities.supportsPriceTranslate) return
    const axisId = this.chart.axes.hitTest(pane.id, mouseX, side)
    if (axisId === null) return
    const unit =
      e.deltaMode === 1 ? AXIS_WHEEL_PIXELS_PER_LINE : e.deltaMode === 2 ? pane.height : 1
    const deltaPx = clampAxisZoomPixels(e.deltaY * unit) * AXIS_WHEEL_PIXELS_TO_DRAG
    e.preventDefault()
    this.chart.axes.zoomAxis(axisId, deltaPx, mouseY - pane.top)
  }

  onAxisPointerDown(e: PointerEvent, side: AxisSide = 'right') {
    if (e.isPrimary === false) return
    this.isTouchSession = e.pointerType === 'touch'
    const location = this.getAxisPointerLocation(e.clientX, e.clientY, side)
    if (!location) return
    if (this.beginScalePriceDrag(e.clientY, location.mouseY, location.mouseX, side)) {
      this.capturePointer(e, this.axisHost(side))
      this.chart.scheduleDraw()
    }
  }

  onAxisPointerMove(e: PointerEvent, side: AxisSide = 'right') {
    if (!e.isPrimary) return
    // 轴区不在绘图区内：指针位置不参与 plot hover 推导，避免几何变化时用陈旧位置重算
    this.lastClientPos = null
    if (e.pointerType === 'touch') {
      this.isTouchSession = true
    }

    if (
      this._state.readonly.isDragging.peek() &&
      this._state.readonly.dragMode.peek() === 'scale-price'
    ) {
      const deltaPx = clampAxisZoomPixels(e.clientY - this.dragStartY)
      if (deltaPx !== 0 && this.activeAxisIdOnDrag) {
        // 轴拖动与滚轮共用同一个缩放入口；锚点在按下时锁定，抓到的价格停在指针下。
        this.chart.axes.zoomAxis(
          this.activeAxisIdOnDrag,
          deltaPx,
          this.scaleAnchorYOnDrag ?? undefined,
        )
        this.dragStartY = e.clientY
      }
      return
    }

    this.updateAxisHoverFromPoint(e.clientX, e.clientY, side)
    const hoverRenderKey = this.getHoverRenderKey()
    if (hoverRenderKey !== this.lastHoverRenderKey) {
      this.lastHoverRenderKey = hoverRenderKey
      this.chart.scheduleDraw(UpdateLevel.Overlay)
    }
  }

  onAxisPointerUp(e: PointerEvent) {
    this.onPointerUp(e)
  }

  onAxisPointerLeave(e: PointerEvent, side: AxisSide = 'right') {
    if (e.isPrimary === false) return
    if (
      this._state.readonly.isDragging.peek() &&
      this._state.readonly.dragMode.peek() === 'scale-price'
    )
      return
    // 直接从一侧轴带移到另一侧时不打断悬停；其余离开统一清空。
    const next = e.relatedTarget
    if (next instanceof Node) {
      const other = this.axisHost(side === 'left' ? 'right' : 'left')
      if (other?.contains(next)) return
    }
    this.clearAxisHover()
  }

  /** 清空轴带悬停；轴身份同时表达所在 Pane，不再维护第二份 Pane 状态。 */
  private clearAxisHover(): void {
    this._state.actions.setAxisHover(null)
  }

  /** 检查是否正在拖拽 */
  isDraggingState(): boolean {
    return this._state.readonly.isDragging.peek()
  }

  /** 命中可拖拽分隔线（返回上方 paneId） */
  private hitTestPaneSeparator(mouseY: number): string | null {
    const geometry = this.chart.kernel.pane.readonly.paneGeometry.peek()
    const SEP_HIT_HALF = 5
    for (let i = 0; i < geometry.length - 1; i++) {
      const upper = geometry[i]!
      const boundaryY = upper.top + upper.height
      if (Math.abs(mouseY - boundaryY) <= SEP_HIT_HALF) {
        return upper.id
      }
    }
    return null
  }

  private getPaneByY(mouseY: number) {
    const geometry = this.chart.kernel.pane.readonly.paneGeometry
      .peek()
      .find((pane) => mouseY >= pane.top && mouseY < pane.top + pane.height)
    return geometry
      ? (this.chart
          .getPaneRenderers()
          .find((renderer) => renderer.getPane().id === geometry.id && renderer.getPane().hasAxes)
          ?.getPane() ?? null)
      : null
  }

  private getPlotPointerLocation(clientX: number, clientY: number): PointerLocation | null {
    const container = this.chart.getDom().container
    const rect = container.getBoundingClientRect()
    const mouseX = clientX - rect.left
    const mouseY = clientY - rect.top
    return { mouseX, mouseY }
  }

  private getAxisPointerLocation(
    clientX: number,
    clientY: number,
    side: AxisSide,
  ): PointerLocation {
    const host = this.axisHost(side)
    const rect = host?.getBoundingClientRect()
    if (!rect) return { mouseX: Number.NaN, mouseY: Number.NaN }
    return { mouseX: clientX - rect.left, mouseY: clientY - rect.top }
  }

  private axisHost(side: AxisSide): HTMLElement | null | undefined {
    const dom = this.chart.getDom()
    return side === 'left' ? dom.leftAxisLayer : dom.rightAxisLayer
  }

  private beginScalePriceDrag(clientY: number, mouseY: number, mouseX: number, side: AxisSide) {
    const pane = this.getPaneByY(mouseY)
    if (!pane) return false
    const axisId = this.chart.axes.hitTest(pane.id, mouseX, side)
    if (axisId === null) return false
    this._state.actions.beginDrag('scale-price')
    this.dragStartY = clientY
    this.activePaneIdOnDrag = pane.id
    this.activeAxisIdOnDrag = axisId
    // 抓取位置就是缩放锚点：后续拖动保持该价位停在指针下。
    this.scaleAnchorYOnDrag = mouseY - pane.top
    this._state.actions.setAxisHover(axisId)
    this._state.actions.setSeparatorHover(null)
    // 纵向缩放价格轴同样隐藏十字线，但保留取值索引，Legend 数值不随之变化。
    this._state.actions.updateCrosshair(null, null)
    this._state.actions.updateHover(null, pane.id)
    return true
  }

  private capturePointer(e: PointerEvent, element: HTMLElement | null | undefined): void {
    if (!element) return
    this.activePointerId = e.pointerId
    this.pointerCaptureElement = element
    try {
      element.setPointerCapture(e.pointerId)
    } catch {
      // 某些嵌入式宿主不支持 capture；仍以明确的结束事件维护会话。
    }
  }

  private isActivePointer(e: PointerEvent): boolean {
    return this.activePointerId === null || this.activePointerId === e.pointerId
  }

  /** 统一收束拖拽会话；先清指针字段，避免 release 触发 lostpointercapture 时重入。 */
  private endDragSession(releaseCapture = true): void {
    const pointerId = this.activePointerId
    const captureElement = this.pointerCaptureElement
    this.activePointerId = null
    this.pointerCaptureElement = null
    this._state.actions.endDrag()
    this.activePaneIdOnDrag = null
    this.activeAxisIdOnDrag = null
    this.scaleAnchorYOnDrag = null
    this.separatorResizeSession = null
    if (releaseCapture && pointerId !== null && captureElement?.hasPointerCapture(pointerId)) {
      captureElement.releasePointerCapture(pointerId)
    }
    // 即使松手后没有 hover 或数据变化，也需要一次帧提交来统一收缩纵轴。
    this.chart.scheduleDraw(UpdateLevel.Overlay)
  }

  /**
   * 清除悬停派生状态。
   * @param keepValueIndex 拖拽期间为 true：只隐藏十字线，保留取值索引，避免 Legend 数值随视口漂移
   */
  clearHover(keepValueIndex = false) {
    this.hoverFlushPending = false
    this.lastHoverRenderKey = ''
    this.clearAxisHover()
    this._state.actions.updateCrosshair(null, null, keepValueIndex ? undefined : null)
    this._state.actions.updateHover(null, null)
    this.chart.clearDrawingHover()
  }

  private clearSeparatorState() {
    this.separatorResizeSession = null
    this._state.actions.setSeparatorHover(null)
    this.clearAxisHover()
  }

  /**
   * 从屏幕坐标更新 hover 状态
   * @param clientX 屏幕 x 坐标
   * @param clientY 屏幕 y 坐标
   */

  private updateAxisHoverFromPoint(clientX: number, clientY: number, side: AxisSide) {
    const location = this.getAxisPointerLocation(clientX, clientY, side)
    if (!location) return

    const { mouseX, mouseY } = location
    const viewport = this.chart.getViewport()
    const plotHeight =
      viewport?.plotHeight ?? Math.max(1, Math.round(this.chart.getDom().container.clientHeight))
    if (mouseY < 0 || mouseY > plotHeight) {
      this.clearAxisHover()
      return
    }

    const pane = this.getPaneByY(mouseY)
    const axisId = pane === null ? null : this.chart.axes.hitTest(pane.id, mouseX, side)
    batch(() => {
      this._state.actions.setAxisHover(axisId)
      this._state.actions.setSeparatorHover(null)
      this._state.actions.updateCrosshair(null, null, null)
      this._state.actions.updateHover(null, pane?.id ?? null)
    })
  }

  /**
   * 指针悬停检测（coordinator）
   *
   * 每次指针移动时触发，按优先级依次检测：
   * 边界 → pane 分隔器 → K 线 bar → 十字线定位 → candle 命中 → tooltip。
   * 每个步骤都可能提前 return，无需执行后续检测。
   */
  /** @internal 公开给外部在合适的时机触发十字线重算（如封存新视图快照之后） */
  updatePlotHoverFromPoint(clientX: number, clientY: number) {
    const ctx = this.resolveHoverContext(clientX, clientY)
    if (!ctx) return

    if (this.handleSeparatorHit(ctx)) return

    const bar = this.findNearestBar(ctx)
    if (!bar) {
      this.clearHover()
      return
    }

    this.positionCrosshair(ctx, bar)

    const currentView = this.chart.kernel.viewport.readonly.viewSnapshot.peek()
    if (!currentView) return
    if (currentView.hoverKind === 'point') {
      this.handleTimeshareHover(ctx, bar)
      return
    }

    if (this.tooltipPositionMode === 'adaptive') {
      // 两侧空白槽位无 OHLC：十字线保留，hover/tooltip 不放行。
      this._state.actions.setHoveredIndex(
        bar.globalIdx >= 0 && bar.globalIdx < this.chart.getInternalData().length
          ? bar.globalIdx
          : null,
      )
      this.updateTooltip(ctx)
      return
    }

    if (!this.hitTestCandle(ctx, bar)) {
      this._state.actions.setHoveredIndex(null)
      return
    }

    this._state.actions.setHoveredIndex(bar.globalIdx)
    this.updateTooltip(ctx)
  }

  /**
   * 解析悬停上下文
   *
   * 将 client 坐标转换为 plot 坐标，并做边界检查。
   * 返回 null 表示指针不在 plot 区域内。
   */
  private resolveHoverContext(clientX: number, clientY: number): HoverContext | null {
    const location = this.getPlotPointerLocation(clientX, clientY)
    if (!location) return null

    const { mouseX, mouseY } = location
    const viewport = this.chart.getViewport()
    const scrollLeft = this.chart.kernel.viewport.readonly.scroll.peek()
    if (!viewport || scrollLeft === null) {
      this.clearHover()
      return null
    }
    const { viewWidth, viewHeight, plotWidth, plotHeight, dpr } = viewport

    if (mouseX < 0 || mouseY < 0 || mouseX > plotWidth || mouseY > plotHeight) {
      this.clearHover()
      return null
    }

    return {
      mouseX,
      mouseY,
      plotWidth,
      plotHeight,
      viewWidth,
      viewHeight,
      scrollLeft,
      dpr,
      worldX: scrollLeft + mouseX,
    }
  }

  /**
   * 检测 pane 分隔器悬停
   *
   * 若指针悬浮在 pane 分隔条上，清除十字线状态并返回 true。
   */
  private handleSeparatorHit(ctx: HoverContext): boolean {
    this.clearAxisHover()
    const separatorUpperPaneId = this.hitTestPaneSeparator(ctx.mouseY)
    this._state.actions.setSeparatorHover(separatorUpperPaneId)
    if (separatorUpperPaneId) {
      this._state.actions.updateCrosshair(null, null, null)
      this._state.actions.updateHover(null, null)
      return true
    }
    return false
  }

  /**
   * 查找最近邻 K 线 bar
   *
   * K 线直接按网格求解，过去和未来槽位不依赖帧数组；分时查找真实交易数据中心。
   */
  private findNearestBar(ctx: HoverContext): NearestBar | null {
    const view = this.frameView
    if (!view || !view.ready) return null
    const globalIdx = view.indexAtWorld(ctx.worldX)
    if (globalIdx === null) return null
    const center = view.worldAtIndex(globalIdx)
    if (center === null) return null
    return {
      localIdx: globalIdx - view.range.start,
      globalIdx,
      kLineStartX: center - view.kWidth / 2,
      widthLogical: view.kWidth,
    }
  }

  /**
   * 定位十字线
   *
   * 根据最近邻 bar 设置 crosshairIndex、crosshairPos（snap 到 K 线中心）
   * 以及 crosshairPrice（鼠标 Y → 价格）。
   * 索引无效时清除十字线状态。
   */
  private positionCrosshair(ctx: HoverContext, bar: NearestBar): void {
    const { mouseY, scrollLeft, plotWidth, plotHeight } = ctx
    const pane = this.getPaneByY(mouseY)
    this._state.actions.setActivePaneId(pane?.id || null)

    const centerX = bar.kLineStartX + bar.widthLogical / 2
    const snappedX = centerX - scrollLeft

    // 多轴不存在单一数值；各轴标签从同一屏幕 Y 分别反算，不能借用主轴。
    const price =
      pane && pane.axes.length === 1 && pane.primaryAxisId !== null
        ? pane.axis(pane.primaryAxisId).yToPrice(mouseY - pane.top)
        : null
    this._state.actions.updateCrosshair(
      {
        x: Math.min(Math.max(snappedX, 0), plotWidth),
        y: Math.min(Math.max(mouseY, 0), plotHeight),
      },
      price,
      bar.globalIdx,
    )
  }

  /**
   * 分时模式悬停处理
   *
   * 分时模式下直接设置 hoveredIndex 并计算 tooltip 位置后返回，
   * 不执行 candle body/wick 命中检测。
   */
  private handleTimeshareHover(ctx: HoverContext, bar: NearestBar): void {
    this._state.actions.setHoveredIndex(bar.globalIdx)
    this.updateTooltip(ctx)
  }

  /**
   * Candle 实体/影线命中检测
   *
   * 检测指针是否落在 K 线实体内或影线上。
   * 小实体（< 20px）和短影线（< 8px）会扩展命中区域以保证涨停/跌停等极端行情的可用性。
   * 未命中时返回 false。
   */
  private hitTestCandle(ctx: HoverContext, bar: NearestBar): boolean {
    const { mouseY, worldX } = ctx
    const data = this.chart.getInternalData()
    // 未来槽位无 OHLC：显式短路，语义不靠 data[idx] undefined 巧合
    if (typeof this.crosshairIndex === 'number' && this.crosshairIndex >= data.length) return false
    const k =
      typeof this.crosshairIndex === 'number'
        ? (data?.[this.crosshairIndex] as KLineData | undefined)
        : undefined
    const pane = this.getPaneByY(mouseY)

    if (!k || !pane || this.chart.axes.bindingFor(CANDLE_LAYER_ID).paneId !== pane.id) return false

    const localY = mouseY - pane.top
    const priceBinding = this.chart.axes.bindingFor(CANDLE_LAYER_ID)
    const axis = this.chart.axes.get(priceBinding.axisId)
    const openY = axis.priceToY(k.open)
    const closeY = axis.priceToY(k.close)
    const highY = axis.priceToY(k.high)
    const lowY = axis.priceToY(k.low)
    const bodyTop = Math.min(openY, closeY)
    const bodyBottom = Math.max(openY, closeY)

    const inUnitX = worldX - bar.kLineStartX
    const cxLogical = bar.widthLogical / 2

    const MIN_BODY_HIT_HEIGHT = 100
    const bodyHeight = Math.abs(bodyBottom - bodyTop)
    const effectiveBodyTop =
      bodyHeight < MIN_BODY_HIT_HEIGHT
        ? (bodyTop + bodyBottom) / 2 - MIN_BODY_HIT_HEIGHT / 2
        : bodyTop
    const effectiveBodyBottom =
      bodyHeight < MIN_BODY_HIT_HEIGHT
        ? (bodyTop + bodyBottom) / 2 + MIN_BODY_HIT_HEIGHT / 2
        : bodyBottom

    const MIN_WICK_HIT_HEIGHT = 8
    const wickHeight = Math.abs(highY - lowY)
    const effectiveWickTop =
      wickHeight < MIN_WICK_HIT_HEIGHT
        ? (highY + lowY) / 2 - MIN_WICK_HIT_HEIGHT / 2
        : Math.min(highY, lowY)
    const effectiveWickBottom =
      wickHeight < MIN_WICK_HIT_HEIGHT
        ? (highY + lowY) / 2 + MIN_WICK_HIT_HEIGHT / 2
        : Math.max(highY, lowY)

    const HIT_WICK_HALF_EXTENDED = 3

    const point = { x: inUnitX, y: localY }
    const bodyRect = rectFromPoints(
      { x: 0, y: effectiveBodyTop },
      { x: bar.widthLogical, y: effectiveBodyBottom },
    )
    const wickRect = rectFromPoints(
      { x: cxLogical - HIT_WICK_HALF_EXTENDED, y: effectiveWickTop },
      { x: cxLogical + HIT_WICK_HALF_EXTENDED, y: effectiveWickBottom },
    )

    return pointInRect(point, bodyRect) || pointInRect(point, wickRect)
  }

  /**
   * 更新 tooltip 位置
   *
   * 使用 computeTooltipPosition 计算 tooltip 的显示位置。
   */
  private updateTooltip(ctx: HoverContext): void {
    const { mouseX, mouseY, viewWidth, viewHeight } = ctx

    if (this.tooltipPositionMode === 'adaptive' && this.tooltipAdaptiveLock === null) {
      this.tooltipAdaptiveLock = isOnRightHalf(mouseX, viewWidth) ? 'top-left' : 'top-right'
    }

    const tooltipResult = computeTooltipPosition({
      mouseX,
      mouseY,
      viewWidth,
      viewHeight,
      tooltipSize: this.tooltipSize,
      mode: this.tooltipPositionMode,
      adaptiveCorner: this.tooltipAdaptiveLock ?? undefined,
      crosshairX: this.crosshairPos?.x,
    })
    this._state.actions.updateTooltip(tooltipResult.pos)
  }

  /**
   * 重置所有交互状态（数据更新时调用）
   */
  reset(): void {
    this.stopInertia()
    this.endDragSession()
    this.dragStartX = 0
    this.dragStartY = 0
    this.scrollStartX = 0
    this.clearSeparatorState()
    this.isTouchSession = false
    this.pinchTracker.reset()
    this._state.actions.updateCrosshair(null, null, null)
    this._state.actions.updateHover(null, null)
    this.frameView = null
    this.lastHoverRenderKey = ''
  }

  /** 获取十字线指向的 K 线索引 */
  getCrosshairIndex(): number | null {
    return this.crosshairIndex
  }

  /**
   * 锁定垂直光标到指定槽位。
   *
   * 槽位是当前周期的逻辑索引，未来槽位没有真实 K 线：用序列时间投影按常规槽距
   * 外推时间戳，锁定对象仍然只有时间与槽距，屏幕位置由渲染帧重新投影。
   *
   * @param index 当前序列的逻辑槽位；负槽位或无法推算时间时返回 false
   */
  lockCrosshairAt(index: number): boolean {
    if (index < 0) return false
    const data = this.chart.getInternalData()
    const timestamp =
      data[index]?.timestamp ?? createSeriesTimeProjection(data).logicalToTime(index)
    if (timestamp === null) return false
    const lock: CrosshairLock = Object.freeze({
      timestamp,
      intervalMs: resolveSeriesInterval(data),
    })
    this._state.actions.setCrosshairLock(lock)
    this.chart.scheduleDraw(UpdateLevel.Overlay)
    return true
  }

  /** 解除锁定；没有锁定时不触发重绘。 */
  unlockCrosshair(): void {
    if (this._state.readonly.crosshairLock.peek() === null) return
    this._state.actions.setCrosshairLock(null)
    this.chart.scheduleDraw(UpdateLevel.Overlay)
  }
}
