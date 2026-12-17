/** 缩放手势协调：所有入口通过同一槽位变换原子提交视口。 */
import type { ChartDataView } from '../../foundation/types/chartView.js'
import { SCALE_X_STRATEGIES, type ScaleXSnapshot } from '../scale/index.js'
import type { OptionsStateModule } from '../state/optionsState.js'
import type { ViewportStateModule } from '../state/viewportState.js'
import { clampZoomLevel, zoomLevelToKWidth } from './zoom.js'

/** 临界阻尼响应速度（每毫秒）及连续轨迹到达精确终点的时间。 */
const ZOOM_FREQUENCY = 0.035
const ZOOM_DURATION_MS = 300
const WHEEL_ZOOM_RATE = Math.LN2 / 500
const WHEEL_LINE_PIXELS = 16
const TRACKPAD_PIXEL_THRESHOLD = 4
const WHEEL_GESTURE_IDLE_MS = 150

interface ZoomMotion {
  view: ChartDataView
  targetLevel: number
  position: number
  velocity: number
  direction: number
  started: number
  from: number
  initialVelocity: number
  finalFrame: boolean
  anchor: number
  slot: number
  expectedLevel: number
  expectedScroll: number
}

/** 一次缩放动画的起始快照、目标档位与指针锚点。 */
interface ZoomStart {
  initial: ScaleXSnapshot
  target: number
  anchor: number
}

/** 把滚动事件换算成像素增量；行模式与页模式使用不同基准。 */
function wheelPixels(deltaY: number, deltaMode: number, plotHeight: number): number {
  if (deltaMode === 1) return deltaY * WHEEL_LINE_PIXELS
  if (deltaMode === 2) return deltaY * plotHeight
  return deltaY
}

export interface ZoomDependencies {
  viewport: ViewportStateModule
  options: OptionsStateModule
  onChange?: () => void
  onFinish?: () => void
  onStart?: () => void
}

export class ChartZoomController {
  private animationFrame: number | null = null
  private motion: ZoomMotion | null = null
  private lastWheelTime = -Infinity
  private directWheelGesture = false

  get isAnimating(): boolean {
    return this.animationFrame !== null
  }

  /** 新拖拽、视图切换和销毁时保留当前尺寸并取消过渡。 */
  stopAnimation(): void {
    if (this.animationFrame !== null) cancelAnimationFrame(this.animationFrame)
    this.animationFrame = null
    this.motion = null
  }

  /** 将现有公开档位映射到对数宽度，保持档位 API 的原有含义。 */
  private zoomPosition(level: number): number {
    return Math.log(zoomLevelToKWidth(level, this.deps.options.readonly.options.peek()))
  }

  /** 将动画中的对数宽度还原成连续档位。 */
  private positionLevel(position: number, current: number): number {
    const options = this.deps.options.readonly.options.peek()
    if (options.maxKWidth === options.minKWidth) return current
    const level =
      1 +
      ((Math.exp(position) - options.minKWidth) / (options.maxKWidth - options.minKWidth)) *
        (this.zoomLevelCount - 1)
    return Math.max(1, Math.min(this.zoomLevelCount, level))
  }

  /** 外部导航、切换视图或尺寸写入后不再延续旧动画。 */
  private motionIsCurrent(motion: ZoomMotion): boolean {
    const view = this.deps.viewport.readonly.viewSnapshot.peek()
    if (!view) return false
    return (
      view.view === motion.view &&
      view.capabilities.allowZoom &&
      this.currentZoomLevel === motion.expectedLevel &&
      view.scroll === motion.expectedScroll
    )
  }

  /** 校验缩放输入并捕获可动画的起点；不可缩放时返回 null。 */
  private prepareZoom(level: number, pointerX?: number): ZoomStart | null {
    if (!Number.isFinite(level) || (pointerX !== undefined && !Number.isFinite(pointerX)))
      return null
    const initial = this.deps.viewport.readonly.viewSnapshot.peek()
    if (!initial?.capabilities.allowZoom || !(initial.grid.step > 0)) return null
    return {
      initial,
      target: Math.max(1, Math.min(this.zoomLevelCount, level)),
      anchor: pointerX ?? initial.viewportWidth / 2,
    }
  }

  /** 更新连续目标与指针锚点，复用正在运行的动画。 */
  private animateZoom(level: number, pointerX?: number): void {
    const start = this.prepareZoom(level, pointerX)
    if (!start) return
    if (this.motion && !this.motionIsCurrent(this.motion)) this.stopAnimation()
    if (this.motion) {
      this.retargetMotion(this.motion, start)
      return
    }
    const current = this.currentZoomLevel
    if (current === null || start.target === current) return
    this.deps.onStart?.()
    this.motion = this.createMotion(start, current)
    this.animationFrame = requestAnimationFrame(this.advanceZoom)
  }

  /** 保留现有运动状态，只替换目标档位或指针锚点。 */
  private retargetMotion(motion: ZoomMotion, start: ZoomStart): void {
    if (motion.targetLevel !== start.target) {
      motion.targetLevel = start.target
      motion.from = motion.position
      motion.initialVelocity = motion.velocity
      motion.started = performance.now()
      motion.finalFrame = false
    }
    if (motion.anchor === start.anchor) return
    motion.anchor = start.anchor
    motion.slot =
      (start.initial.scroll + start.anchor - start.initial.grid.origin) / start.initial.grid.step
  }

  /** 从当前档位创建一条新的临界阻尼运动。 */
  private createMotion(start: ZoomStart, level: number): ZoomMotion {
    const position = this.zoomPosition(level)
    return {
      view: start.initial.view,
      targetLevel: start.target,
      position,
      velocity: 0,
      direction: Math.sign(start.target - level),
      started: performance.now(),
      from: position,
      initialVelocity: 0,
      finalFrame: false,
      anchor: start.anchor,
      slot:
        (start.initial.scroll + start.anchor - start.initial.grid.origin) / start.initial.grid.step,
      expectedLevel: level,
      expectedScroll: start.initial.scroll,
    }
  }

  /** 临界阻尼残差乘以平滑终点窗，保留输入速度并在有限时间精确到达目标。 */
  private advanceZoom = (time: number): void => {
    const motion = this.motion
    if (!motion || !this.motionIsCurrent(motion)) {
      this.stopAnimation()
      return
    }
    // 目标帧已在上一轮提交；结束通知只改生命周期，不再改尺寸和导航。
    if (motion.finalFrame) {
      this.stopAnimation()
      this.deps.onChange?.()
      this.deps.onFinish?.()
      return
    }
    const elapsed = Math.max(0, Math.min(ZOOM_DURATION_MS, time - motion.started))
    const progress = elapsed / ZOOM_DURATION_MS
    const target = this.zoomPosition(motion.targetLevel)
    const offset = motion.from - target
    const coefficient = motion.initialVelocity + ZOOM_FREQUENCY * offset
    const decay = Math.exp(-ZOOM_FREQUENCY * elapsed)
    const residual = (offset + coefficient * elapsed) * decay
    // 窗函数两端导数为零：起点继承原速度，终点的位置和速度均精确收敛。
    const window = (1 - progress) ** 2 * (1 + 2 * progress)
    const windowVelocity = (6 * progress * (progress - 1)) / ZOOM_DURATION_MS
    motion.position = target + residual * window
    motion.velocity =
      (motion.initialVelocity - ZOOM_FREQUENCY * coefficient * elapsed) * decay * window +
      residual * windowVelocity
    const finished = progress === 1
    const current = this.currentZoomLevel
    if (current === null) {
      this.stopAnimation()
      return
    }
    this.applyZoom(
      finished ? motion.targetLevel : this.positionLevel(motion.position, current),
      motion.anchor,
      true,
      motion.slot,
    )
    const next = this.deps.viewport.readonly.projected.peek()
    if (!next) {
      this.stopAnimation()
      return
    }
    motion.expectedLevel = next.level
    motion.expectedScroll = next.snapshot.scroll
    motion.finalFrame = finished
    this.animationFrame = requestAnimationFrame(this.advanceZoom)
  }

  /** 输入反向时从当前尺寸响应，避免继续追赶旧方向的累计目标。 */
  private inputBase(direction: number): number | null {
    const current = this.currentZoomLevel
    if (current === null) return null
    const motion = this.motion
    if (!motion) return current
    if (!this.motionIsCurrent(motion)) {
      this.stopAnimation()
      return current
    }
    if (motion.direction !== direction) {
      motion.direction = direction
      motion.velocity = 0
      motion.initialVelocity = 0
      return current
    }
    return motion.targetLevel
  }
  /** 注入视口与选项；导航是唯一状态来源。 */
  constructor(private readonly deps: ZoomDependencies) {}

  /** 当前缩放级别；没有有效投影时为 null。 */
  get currentZoomLevel(): number | null {
    return this.deps.viewport.readonly.projected.peek()?.level ?? null
  }

  /** 当前 K 线宽度；没有有效投影时为 null。 */
  get currentKWidth(): number | null {
    return this.deps.viewport.readonly.viewSnapshot.peek()?.kWidth ?? null
  }

  /** 配置中的缩放级别数量。 */
  get zoomLevelCount(): number {
    return this.deps.options.readonly.options.peek().zoomLevelCount
  }

  /** 切换级别，以指定视口位置为中心；无指针时使用视口中心。 */
  zoomToLevel(level: number, anchorX?: number): void {
    this.stopAnimation()
    this.deps.onStart?.()
    this.applyZoom(level, anchorX)
    this.deps.onFinish?.()
  }

  /** 围绕指针槽位放大一级。 */
  zoomIn(anchorX?: number): void {
    const base = this.inputBase(1)
    if (base === null) return
    this.animateZoom(clampZoomLevel(base + 1, this.zoomLevelCount), anchorX)
  }

  /** 围绕指针槽位缩小一级。 */
  zoomOut(anchorX?: number): void {
    const base = this.inputBase(-1)
    if (base === null) return
    this.animateZoom(clampZoomLevel(base - 1, this.zoomLevelCount), anchorX)
  }

  /** 保留滚动量与单位；小像素增量及触控板捏合直接跟手，其余输入平滑追随。 */
  handleWheel(deltaY: number, viewportX: number, deltaMode = 0, ctrlKey = false): void {
    if (deltaY === 0 || !Number.isFinite(deltaY) || !Number.isFinite(viewportX)) return
    const plotHeight = this.deps.viewport.readonly.layout.peek()?.plotHeight
    if (plotHeight === undefined) return
    this.trackWheelGesture(deltaY, deltaMode, ctrlKey)
    const level = this.wheelLevel(wheelPixels(deltaY, deltaMode, plotHeight), ctrlKey)
    if (level === null) return
    if (!this.directWheelGesture) {
      this.animateZoom(level, viewportX)
      return
    }
    this.stopAnimation()
    this.deps.onStart?.()
    this.applyZoom(level, viewportX, true)
    this.deps.onFinish?.()
  }

  /** 维护滚轮手势类型：空闲超时或非像素模式结束跟手，细粒度输入开启跟手。 */
  private trackWheelGesture(deltaY: number, deltaMode: number, ctrlKey: boolean): void {
    const now = performance.now()
    if (now - this.lastWheelTime > WHEEL_GESTURE_IDLE_MS || deltaMode !== 0) {
      this.directWheelGesture = false
    }
    this.lastWheelTime = now
    // 一旦识别到细粒度输入，本次手势持续跟手，避免增量越过阈值时反复切换路径。
    if (deltaMode === 0 && (ctrlKey || Math.abs(deltaY) < TRACKPAD_PIXEL_THRESHOLD)) {
      this.directWheelGesture = true
    }
  }

  /** 把像素增量映射为连续档位；跟手手势从当前尺寸起步，平滑手势沿用动画目标。 */
  private wheelLevel(pixels: number, ctrlKey: boolean): number | null {
    const base = this.directWheelGesture
      ? this.currentZoomLevel
      : this.inputBase(Math.sign(-pixels))
    if (base === null) return null
    const clamped = Math.max(-500, Math.min(500, pixels))
    return this.positionLevel(
      this.zoomPosition(base) - clamped * WHEEL_ZOOM_RATE * (ctrlKey ? 10 : 1),
      base,
    )
  }

  /** 双指中心与鼠标使用相同的槽位变换。 */
  handlePinch(delta: number, viewportX: number): void {
    const current = this.currentZoomLevel
    if (current === null) return
    this.stopAnimation()
    this.deps.onStart?.()
    this.applyZoom(current + delta, viewportX, true)
  }

  /** 校验并捕获一次缩放提交所需的输入、目标与锚点。 */
  private prepareApplyZoom(level: number, pointerX: number | undefined, continuous: boolean) {
    if (!Number.isFinite(level) || (pointerX !== undefined && !Number.isFinite(pointerX)))
      return null
    const target = continuous
      ? Math.max(1, Math.min(this.zoomLevelCount, level))
      : clampZoomLevel(level, this.zoomLevelCount)
    const current = this.currentZoomLevel
    if (current === null || target === current) return null
    const viewport = this.deps.viewport
    const before = viewport.readonly.viewSnapshot.peek()
    if (!before?.capabilities.allowZoom || !(before.grid.step > 0)) return null
    const plotWidth = viewport.readonly.plotWidth.peek()
    if (plotWidth === null) return null
    return {
      target,
      current,
      before,
      anchor: pointerX ?? plotWidth / 2,
    }
  }

  /**
   * 唯一提交点：把目标档位与槽位锚点交给视口所有者换算并原子提交。
   *
   * @param level 目标档位（会被钳制到可用范围）
   * @param anchorX 槽位锚点所在的视口 X（逻辑像素）
   * @param anchorSlot 锚点槽位（可为小数，表示槽位间的位置）
   */
  private commitView(level: number, anchorX: number, anchorSlot: number): void {
    const viewport = this.deps.viewport
    const before = viewport.readonly.viewSnapshot.peek()
    if (!before?.capabilities.allowZoom) return
    const target = Math.max(1, Math.min(this.zoomLevelCount, level))
    if (viewport.commands.zoomAround(target, anchorSlot, anchorX)) this.deps.onChange?.()
  }

  /** 指针锚定的当前槽位；指针缩放与帧提交共用同一坐标语义。 */
  private slotAt(before: ScaleXSnapshot, anchorX: number): number {
    return (before.scroll + anchorX - before.grid.origin) / before.grid.step
  }

  /** 先保持指针槽位坐标，再由策略在可见数据边界处修正视口。 */
  private applyZoom(
    level: number,
    pointerX?: number,
    continuous = false,
    anchoredSlot?: number,
  ): void {
    const step = this.prepareApplyZoom(level, pointerX, continuous)
    if (!step) return
    const slot = anchoredSlot ?? this.slotAt(step.before, step.anchor)
    this.commitView(step.target, step.anchor, slot)
  }

  /**
   * 程序定位：把一个窗口装进屏幕。
   *
   * 与交互缩放共用同一个提交点；档位未变化时仍然提交，因为定位本身会改变滚动位置。
   *
   * @param target 目标档位、锚点槽位与锚点 X（缺省为左边缘）
   */
  frame(target: { level: number; anchorSlot: number; anchorX?: number }): void {
    if (!Number.isFinite(target.level) || !Number.isFinite(target.anchorSlot)) return
    const anchorX = target.anchorX ?? 0
    if (!Number.isFinite(anchorX)) return
    this.stopAnimation()
    this.deps.onStart?.()
    this.commitView(target.level, anchorX, target.anchorSlot)
  }
}
