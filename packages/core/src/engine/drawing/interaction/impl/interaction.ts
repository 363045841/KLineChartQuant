import { isDrawingInteractive } from '@363045841yyt/klinechart-plot-contracts'
import type { DrawingChartAdapter } from '@/controllers/types.js'
import type { Point } from '@/foundation/geometry/index.js'
import { computed, createSignal, type ReadonlySignal } from '@/foundation/reactivity/signal.js'
import {
  anchorToScreen,
  isScreenPoint,
  resolveDrawingLocation,
  resolveDrawingPointer,
} from '../../geometry/impl/coordinateUtils.js'
import type {
  DrawingPointerAnchor,
  DrawingPointerLocation,
  PointerCoordinates,
  ResolveDrawingPointerOptions,
  ResolvedInteractionAnchor,
} from '../../geometry/types.js'
import type { ActiveMagnetMode, MagnetSnapConfig } from '../../magnet/types.js'
import { MagnetMode } from '../../magnet/types.js'
import { isDrawingMovementLocked } from '../../model/impl/drawingAccess.js'
import { drawingKindDefaultStyle } from '../../model/impl/drawingKindSpecs.js'
import { filterDrawingsInScope } from '../../model/impl/drawingScope.js'
import { getDrawingInputAnchorCount } from '../../model/impl/materializeAnchors.js'
import {
  clearDrawingSelection,
  toggleDrawingSelection,
} from '../../session/impl/DrawingSelection.js'
import { DrawingSessionOverlay } from '../../session/impl/DrawingSessionOverlay.js'
import { requireDrawingType } from '../../shape/registry.js'
import type { DrawingKind, DrawingObject } from '../../types.js'
import type {
  DrawingControlTarget,
  DrawingSelectionMarquee,
  DrawingSnapIndicator,
  DrawingToolId,
  HitResult,
  LineLabelTarget,
} from '../types.js'
import { BOX_SELECT_DRAWING_TOOL_ID, CURSOR_DRAWING_TOOL_ID } from '../types.js'
import { AnchorCollector } from './AnchorCollector.js'
import { DragHandler } from './DragHandler.js'
import { HitTester } from './HitTester.js'
import { PreviewRenderer } from './PreviewRenderer.js'
import { drawingIntersectsSelectionMarquee, hasSelectionMarqueeArea } from './selectionMarquee.js'
import { toSnapIndicator } from './snapIndicator.js'
import { isDrawingToolId } from './toolConfig.js'

/** 命中标签后供宿主渲染就地编辑器的几何快照；与 HitTester 的命中结果同一类型。 */
export type DrawingLineLabelTarget = LineLabelTarget

/** 指针会话的唯一状态：框选、拖拽与待复制互斥，禁止通过多个可空字段推导行为。 */
type DrawingPointerSession =
  | { kind: 'idle' }
  | { kind: 'marquee'; marquee: DrawingSelectionMarquee }
  | { kind: 'duplicate-pending'; pending: DuplicatePending }
  | { kind: 'drag' }
  | { kind: 'place-drag'; tool: DrawingKind; origin: DrawingPointerAnchor }

/** Ctrl 拖动复制在阈值前的待定会话：不写文档，只记录命中与起点。 */
interface DuplicatePending {
  readonly hit: DrawingObject
  readonly targets: ReadonlyArray<DrawingObject>
  readonly startX: number
  readonly startY: number
  readonly startClientX: number
  readonly startClientY: number
}

/** 点击与拖拽的分界：位移超过该像素才算拖动（复制、拖拽放置共用）。 */
const DRAG_START_SLOP_PX = 4

/** 命中结果 → 绘图悬停命中：光标已由命中处给出，这里只做空值收敛。 */

/**
 * 绘图交互控制器 —— 精简事件路由，组合子模块。
 *
 * 已确认图元只写 kernel；预览与拖拽覆盖只在 DrawingSessionOverlay 会话层。
 */
export class DrawingInteractionController {
  private adapter: DrawingChartAdapter
  private sessionOverlay: DrawingSessionOverlay
  private anchorCollector: AnchorCollector
  private previewRenderer: PreviewRenderer
  private hitTester: HitTester
  private dragHandler: DragHandler
  private pendingPaneId: string | null = null
  private readonly pointerSessionSignal = createSignal<DrawingPointerSession>({ kind: 'idle' })
  /** 绘图交互是否持有指针；由指针会话派生，不是第二份可写状态。 */
  readonly pointerActive: ReadonlySignal<boolean> = computed(
    () => this.pointerSessionSignal().kind !== 'idle',
  )
  /** 最近一次落点命中的吸附候选，供渲染层画高亮；仅会话态，不进 kernel。 */
  private pointerSnap: DrawingSnapIndicator | null = null

  constructor(adapter: DrawingChartAdapter) {
    this.adapter = adapter
    this.sessionOverlay = new DrawingSessionOverlay(adapter)
    this.anchorCollector = new AnchorCollector()
    this.previewRenderer = new PreviewRenderer()
    this.hitTester = new HitTester()
    this.dragHandler = new DragHandler()
  }

  /** 渲染合成用：拖拽覆盖 + 预览 */
  getPaintOverlay(): DrawingObject[] {
    return this.sessionOverlay.getPaintOverlay()
  }

  /** 返回当前框选会话，供渲染期投影为临时 primitive。 */
  getSelectionMarquee(): DrawingSelectionMarquee | null {
    const session = this.pointerSessionSignal.peek()
    return session.kind === 'marquee' ? session.marquee : null
  }

  /** 返回当前磁吸命中点，供渲染期投影为高亮圆点。 */
  getSnapIndicator(): DrawingSnapIndicator | null {
    if (this.pointerSessionSignal.peek().kind === 'drag') return this.dragHandler.getSnapIndicator()
    return this.pointerSnap
  }

  /** 统一写入指针会话；pointerActive 由 computed 派生，不再手工同步。 */
  private setPointerSession(session: DrawingPointerSession): void {
    this.pointerSessionSignal.set(session)
  }

  // ============ 工具状态 ============

  getActiveTool(): DrawingToolId {
    return this.adapter.getDrawingToolId()
  }

  /**
   * 会话副作用：清锚点/预览/拖拽/选中。仅 Chart 在写完 kernel 后调用。
   */
  applyToolSession(): void {
    this.anchorCollector.reset()
    this.pendingPaneId = null
    this.resetPointerSession()
    this.sessionOverlay.removePreview()
    this.setSelected([])
  }

  /** 外部文档恢复后丢弃基于旧文档的预览与拖拽工作副本。 */
  cancelPendingChanges(): void {
    this.anchorCollector.reset()
    this.pendingPaneId = null
    if (this.pointerSessionSignal.peek().kind === 'drag') this.adapter.unfreezeHoverTarget?.()
    this.resetPointerSession(false)
    this.sessionOverlay.clearSession()
  }

  /**
   * 设置磁吸档位（off/weak/strong），仅影响绘图模式的锚点落点与预览路径。
   * cursor 命中、框选、标签路径不受磁吸影响。
   */
  setMagnetMode(mode: MagnetMode): void {
    this.adapter.setMagnetMode(mode)
  }

  setContinuousDrawing(enabled: boolean): void {
    this.adapter.setContinuousDrawing(enabled)
  }

  /** 查找指针命中的文本热点（线段中点/填充中心）；只在光标模式且非拖拽时可编辑，锁定图元同样可编辑文本。 */
  getLineLabelTarget(e: PointerEvent, container: HTMLElement): DrawingLineLabelTarget | null {
    if (
      this.getActiveTool() !== CURSOR_DRAWING_TOOL_ID ||
      this.dragHandler.isDragging() ||
      this.pointerSessionSignal.peek().kind === 'duplicate-pending'
    )
      return null
    const pointer = resolveDrawingLocation(e, container, this.adapter)
    if (!pointer) return null
    return this.hitTester.findLabelTarget(
      pointer.x,
      pointer.y,
      this.getSelectableDrawings(pointer.paneId),
      this.adapter,
    )
  }

  // ============ 事件处理 ============

  /**
   * 指针移动：拖拽只写会话覆盖；绘图模式只写预览。均不写 kernel。
   * @returns true 表示事件已消费，需要重绘
   */
  onPointerMove(e: PointerEvent, container: HTMLElement): boolean {
    this.pointerSnap = null
    if (this.pointerSessionSignal.peek().kind === 'duplicate-pending')
      return this.handleDuplicatePendingMove(e, container)
    if (this.pointerSessionSignal.peek().kind === 'drag') return this.handleDragMove(e, container)
    if (this.pointerSessionSignal.peek().kind === 'marquee')
      return this.handleSelectionMarqueeMove(e, container)
    if (this.pointerSessionSignal.peek().kind === 'place-drag')
      return this.handlePlaceDragMove(e, container)

    const activeTool = this.getActiveTool()
    if (activeTool === BOX_SELECT_DRAWING_TOOL_ID) return false
    if (activeTool !== CURSOR_DRAWING_TOOL_ID) {
      const pointer = resolveDrawingPointer(
        e,
        container,
        this.adapter,
        this.resolvePlacementOptions(e),
      )
      this.pointerSnap = toSnapIndicator(pointer)
      if (!pointer) {
        this.sessionOverlay.removePreview()
        return false
      }

      const preview = this.previewRenderer.buildPreview(
        activeTool,
        this.anchorCollector.pendingAnchors,
        pointer,
        pointer.paneId,
        this.adapter.getDrawingWorkspaceId(),
        this.adapter.getDrawingSymbolKey(),
      )
      if (!preview) {
        this.sessionOverlay.removePreview()
        return false
      }

      this.sessionOverlay.setPreview(preview)
      return true
    }

    return false
  }

  /**
   * 指针按下：光标模式命中+选中+开拖；绘图模式创建或累积锚点。
   * @returns true 表示事件已消费
   */
  onPointerDown(e: PointerEvent, container: HTMLElement): boolean {
    const activeTool = this.getActiveTool()
    if (activeTool === CURSOR_DRAWING_TOOL_ID) {
      return this.handleCursorDown(e, container)
    }

    if (activeTool === BOX_SELECT_DRAWING_TOOL_ID) {
      return this.handleBoxSelectDown(e, container)
    }

    const pointer = resolveDrawingPointer(
      e,
      container,
      this.adapter,
      this.resolvePlacementOptions(e),
    )
    this.pointerSnap = toSnapIndicator(pointer)
    if (!pointer) return false

    // 拖拽放置：按下记起点，移动只画虚线框，抬起且越过阈值才提交。
    if (requireDrawingType(activeTool).placement === 'drag') {
      this.setPointerSession({ kind: 'place-drag', tool: activeTool, origin: pointer })
      this.sessionOverlay.removePreview()
      return true
    }

    const anchorCount = getDrawingInputAnchorCount(activeTool)

    if (anchorCount === 1) {
      this.completeDrawing(activeTool, pointer.paneId, [pointer])
      return true
    }

    if (anchorCount > 1) {
      if (this.pendingPaneId === null) this.pendingPaneId = pointer.paneId
      const result = this.anchorCollector.addAnchor(pointer, activeTool)
      if (result) {
        this.pendingPaneId = null
        this.completeDrawing(activeTool, pointer.paneId, result)
      } else {
        // 点击后立即刷新草稿，首点无需等待下一次 pointermove 才可见。
        const preview = this.previewRenderer.buildPreview(
          activeTool,
          this.anchorCollector.pendingAnchors,
          pointer,
          pointer.paneId,
          this.adapter.getDrawingWorkspaceId(),
          this.adapter.getDrawingSymbolKey(),
        )
        if (preview) this.sessionOverlay.setPreview(preview)
      }
      return true
    }

    return false
  }

  /**
   * 指针抬起：拖拽结果一次 commit 到 kernel。
   * @returns true 表示事件已消费
   */
  onPointerUp(e: PointerEvent, container: HTMLElement): boolean {
    const session = this.pointerSessionSignal.peek()
    this.setPointerSession({ kind: 'idle' })
    this.pointerSnap = null
    if (session.kind === 'place-drag') {
      this.finishPlaceDrag(e, container, session)
      return true
    }
    if (session.kind === 'marquee') {
      this.adapter.requestDraw?.()
      this.commitSelectionMarquee(session.marquee)
      return true
    }
    if (session.kind === 'duplicate-pending') {
      this.adapter.unfreezeHoverTarget?.()
      this.toggleSelected([session.pending.hit])
      return true
    }
    if (session.kind !== 'drag') return false
    this.sessionOverlay.commitDrags()
    this.dragHandler.endDrag()
    // 解冻悬停目标：下一次 hover flush 重新按当前位置命中。
    this.adapter.unfreezeHoverTarget?.()
    return true
  }

  // ============ 私有方法 ============

  /**
   * 修饰键 → 落点约束的唯一映射。宿主只透传 PointerEvent，落点语义全部在引擎内决定。
   *
   * - Shift：锁角到最近的 45° 方向。值吸附会改写方向约束的结果，所以磁吸同时让位；
   *   没有参考点时（单锚点工具、首个锚点、单锚点图元）只剩「关闭磁吸」这一半语义。
   * - Ctrl/Meta：取反磁吸（TV 官方 Magnet Mode 语义）——off 临时开启并取 strong
   *   （TV 对「磁吸开」的定义即吸附 OHLC 四值），weak/strong 临时关闭。
   * - 无修饰键：按当前档位。
   * @param e 指针事件（修饰键来源）
   * @param origin 锁角参考点；调用方按会话给出，没有参考点时传 null
   */
  private resolvePlacementModifiers(
    e: PointerEvent,
    origin: Point | null,
  ): Pick<ResolveDrawingPointerOptions, 'magnet' | 'angleLock'> {
    const magnetMode = this.adapter.getMagnetMode()
    if (e.shiftKey) return origin === null ? {} : { angleLock: { origin } }
    if (e.ctrlKey || e.metaKey) {
      return magnetMode === MagnetMode.Off
        ? { magnet: this.createMagnetConfig(MagnetMode.Strong) }
        : {}
    }
    return magnetMode === MagnetMode.Off ? {} : { magnet: this.createMagnetConfig(magnetMode) }
  }

  /**
   * 构建磁吸配置：候选源直接读适配器。
   * 排除集合默认为空，拖拽方在调用前用本次拖拽的图元覆盖。
   */
  private createMagnetConfig(mode: ActiveMagnetMode): MagnetSnapConfig {
    return {
      mode,
      excludeDrawingIds: [],
      sources: {
        getLines: (paneId) => this.adapter.getSnapLines(paneId),
        getIndicatorValues: (paneId, barIndex) => this.adapter.getIndicatorValues(paneId, barIndex),
      },
    }
  }

  /**
   * 绘制路径的锁角参考点：最近落下的锚点，按当前视口每帧重新投影。
   * 单锚点工具或首个锚点还没有参考点，返回 null（此时 Shift 只关磁吸）。
   */
  private resolveDraftAngleOrigin(): Point | null {
    if (this.pendingPaneId === null) return null
    const pending = this.anchorCollector.getLast()
    if (!pending) return null
    const screen = anchorToScreen(pending, this.pendingPaneId, this.adapter)
    return isScreenPoint(screen) ? { x: screen.x, y: screen.y } : null
  }

  /**
   * 绘图落点解析选项：落点约束 + 出界钳制。
   * 进行中的多锚点图元固定在其起始 Pane 内，指针移出该 Pane（含轴区）时贴边继续预览，
   * 不再因落点解析失败而抹掉预览。首个锚点仍要求落在有效 Pane 内。
   */
  private resolvePlacementOptions(e: PointerEvent): ResolveDrawingPointerOptions {
    const activeTool = this.getActiveTool()
    const options: ResolveDrawingPointerOptions = {
      snapToSlot: true,
      ...this.resolvePlacementModifiers(e, this.resolveDraftAngleOrigin()),
      clampDataEnd:
        isDrawingToolId(activeTool) && requireDrawingType(activeTool).clampAnchorToDataEnd,
    }
    return this.pendingPaneId === null ? options : { ...options, clampPaneId: this.pendingPaneId }
  }

  private handleCursorDown(e: PointerEvent, container: HTMLElement): boolean {
    const result = this.findDrawingHit(e, container)
    if (!result) {
      if (!this.preservesSelection(e)) this.clearSelection()
      return false
    }
    const { pointer, hit } = result

    if (hit.isBackground) {
      // 背景填充不消费指针：清空选择后交还图表平移。
      if (!this.preservesSelection(e)) this.clearSelection()
      return false
    }

    // Shift 立即切换选择；Ctrl/Meta 延迟到松开或越过拖动阈值再决定。
    if (e.shiftKey) {
      this.toggleSelected([hit.drawing])
      return true
    }
    if (e.ctrlKey || e.metaKey) {
      this.startDuplicatePending(e, pointer, hit)
      return true
    }
    this.beginMove(pointer, hit)
    return true
  }

  /** 带修饰键的空白点击保留选择；无修饰键才清空。 */
  private preservesSelection(e: PointerEvent): boolean {
    return e.ctrlKey || e.metaKey || e.shiftKey
  }

  /** 命中未选中的图元时先改选择，再按整组已选图元开始拖拽。 */
  private beginMove(pointer: DrawingPointerLocation, hit: HitResult): void {
    const selectedDrawings = this.sessionOverlay.getSelectedDrawings()
    const isSelected = selectedDrawings.some((drawing) => drawing.id === hit.drawing.id)
    if (!isSelected) this.setSelected([hit.drawing])
    this.startDrag(pointer, hit, isSelected ? selectedDrawings : [hit.drawing])
  }

  /** 框选工具优先拖拽已选图元，其他位置才进入框选会话。 */
  private handleBoxSelectDown(e: PointerEvent, container: HTMLElement): boolean {
    const result = this.findDrawingHit(e, container)
    if (
      result &&
      !result.hit.isBackground &&
      this.adapter.getSelectedDrawingIds().includes(result.hit.drawing.id)
    ) {
      this.startDrag(result.pointer, result.hit, this.sessionOverlay.getSelectedDrawings())
      return true
    }
    return this.startSelectionMarquee(e, container)
  }

  /** 查找当前 Pane 和工作区内被指针命中的图元；选中集合决定线段中点手柄是否参与命中。 */
  private findDrawingHit(
    e: PointerEvent,
    container: HTMLElement,
  ): { pointer: DrawingPointerLocation; hit: HitResult } | null {
    const pointer = resolveDrawingLocation(e, container, this.adapter)
    if (!pointer) return null
    const hit = this.findSelectableHit(pointer)
    return hit ? { pointer, hit } : null
  }

  /** 命中当前 Pane 与工作区内可选中图元的拖拽目标；手柄只在图元被选中时参与命中。 */
  private findSelectableHit(pointer: DrawingPointerLocation): HitResult | null {
    return this.hitTester.hitTest(
      pointer.x,
      pointer.y,
      this.getSelectableDrawings(pointer.paneId),
      this.adapter,
      new Set(this.adapter.getSelectedDrawingIds()),
    )
  }

  /**
   * 指针悬停的绘图命中，与命中结果同一份契约；光标随命中一起返回，宿主不再二次推导。
   * 与命中共用同一份选中集合与手柄布局：靠边手柄与中点手柄只在图元被选中时可悬停。
   * @param pointer 指针 client 坐标；一般由 hover flush 用缓存的指针位置传入
   * @returns 命中结果；没有可拖拽目标时为 null
   */
  getHoveredHit(pointer: PointerCoordinates, container: HTMLElement): HitResult | null {
    const tool = this.getActiveTool()
    if (tool !== CURSOR_DRAWING_TOOL_ID && tool !== BOX_SELECT_DRAWING_TOOL_ID) return null
    if (
      this.dragHandler.isDragging() ||
      this.pointerSessionSignal.peek().kind === 'duplicate-pending'
    )
      return null
    const resolved = resolveDrawingLocation(pointer, container, this.adapter)
    if (!resolved) return null
    const hit = this.findSelectableHit(resolved)
    // 悬停只认本体：背景填充不改变光标。
    return hit?.isBackground === true ? null : hit
  }

  /**
   * 公开控件命中：只对已选中的图元检查形状暴露的控件（如放大镜的周期 chip）。
   *
   * @param e 指针事件
   * @param container 图表容器
   * @returns 命中的控件与 Pane 局部矩形；未命中或非光标模式时为 null
   */
  getControlTarget(e: PointerEvent, container: HTMLElement): DrawingControlTarget | null {
    if (this.getActiveTool() !== CURSOR_DRAWING_TOOL_ID) return null
    if (this.dragHandler.isDragging()) return null
    if (this.pointerSessionSignal.peek().kind !== 'idle') return null
    const pointer = resolveDrawingLocation(e, container, this.adapter)
    if (!pointer) return null
    return this.hitTester.findControl(
      pointer.x,
      pointer.y,
      this.getSelectableDrawings(pointer.paneId),
      this.adapter,
      new Set(this.adapter.getSelectedDrawingIds()),
    )
  }

  /**
   * 公开命中查询：返回容器局部坐标 (x, y) 处的图元，供橡皮擦、对象树 hover 等宿主交互使用。
   * 过滤口径与光标点选一致（当前 Pane + 当前工作区 + 可见，含选中填充升格），
   * 但背景填充不算命中；锁定图元同样命中，编辑策略由调用方决定。
   * 传选中集合：选中态的可拖填充（矩形/圆/椭圆/区间/多空计划）按本体命中。
   * @param x 容器局部 X 坐标（px）
   * @param y 容器局部 Y 坐标（px）
   * @returns 命中的图元；未命中或 Pane 不可解析时返回 null
   */
  hitTestAt(x: number, y: number): DrawingObject | null {
    const pane = this.adapter.getPaneAtY(y)
    if (!pane) return null
    const hit = this.hitTester.hitTest(
      x,
      y - pane.top,
      this.getSelectableDrawings(pane.paneId),
      this.adapter,
      new Set(this.adapter.getSelectedDrawingIds()),
    )
    return hit && !hit.isBackground ? hit.drawing : null
  }

  /** 当前 Pane、标的、工作区与周期内可被选中/命中的图元（可见、非指标、非预览；锁定图元也在内）。 */
  private getSelectableDrawings(paneId: string): DrawingObject[] {
    return filterDrawingsInScope(this.sessionOverlay.getNonPreview(), {
      paneId,
      workspaceId: this.adapter.getDrawingWorkspaceId(),
      symbolKey: this.adapter.getDrawingSymbolKey(),
      period: this.adapter.getDrawingPeriod(),
    }).filter((drawing) => drawing.visible && isDrawingInteractive(drawing))
  }

  /** 进入拖拽会话；锚点与中点手柄命中只拖动命中图元，主体命中拖动整个选择组；移动被锁的图元一律不参与。 */
  private startDrag(
    pointer: DrawingPointerLocation,
    hit: HitResult,
    selectedDrawings: ReadonlyArray<DrawingObject>,
  ): void {
    const target = hit.target
    const globalLocked = this.adapter.isGlobalDrawingLocked()
    const targets = (target.type === 'all' ? selectedDrawings : [hit.drawing]).filter(
      (drawing) => !isDrawingMovementLocked(drawing, globalLocked),
    )
    if (targets.length === 0) return
    this.dragHandler.startDrag(targets, target, pointer.x, pointer.y)
    this.setPointerSession({ kind: 'drag' })
    // 冻结悬停目标：拖拽中指针会离开锚点，实时命中会把光标重算成 none。
    this.adapter.freezeHoverTarget?.()
  }

  /** Ctrl 按下只进入待复制会话；越过阈值才生成真实副本，未越过按 Ctrl+单击处理。 */
  private startDuplicatePending(
    e: PointerEvent,
    pointer: DrawingPointerLocation,
    hit: HitResult,
  ): void {
    const selectedDrawings = this.sessionOverlay.getSelectedDrawings()
    const isSelected = selectedDrawings.some((drawing) => drawing.id === hit.drawing.id)
    const globalLocked = this.adapter.isGlobalDrawingLocked()
    const targets = (isSelected ? selectedDrawings : [hit.drawing]).filter(
      (drawing) => !isDrawingMovementLocked(drawing, globalLocked),
    )
    if (targets.length === 0) {
      this.toggleSelected([hit.drawing])
      return
    }
    this.setPointerSession({
      kind: 'duplicate-pending',
      pending: {
        hit: hit.drawing,
        targets,
        startX: pointer.x,
        startY: pointer.y,
        startClientX: e.clientX,
        startClientY: e.clientY,
      },
    })
    this.adapter.freezeHoverTarget?.()
  }

  /** 待复制会话：阈值前只消费事件；越过阈值后生成真实副本并转入普通拖拽。 */
  private handleDuplicatePendingMove(e: PointerEvent, container: HTMLElement): boolean {
    const session = this.pointerSessionSignal.peek()
    if (session.kind !== 'duplicate-pending') return false
    const pending = session.pending
    const moved = Math.hypot(e.clientX - pending.startClientX, e.clientY - pending.startClientY)
    if (moved < DRAG_START_SLOP_PX) return true
    // 副本只在原 Pane 内生成；指针离开该 Pane 时继续等待，避免在原地留下副本。
    const pointer = resolveDrawingLocation(e, container, this.adapter)
    if (!pointer || pointer.paneId !== pending.targets[0]!.paneId) return true
    const copies = this.adapter.duplicateDrawings(
      pending.targets.map((target) => ({ id: target.id, anchors: target.anchors })),
    )
    if (copies.length === 0) {
      this.resetPointerSession()
      return true
    }
    this.dragHandler.startDrag(copies, { type: 'all' }, pending.startX, pending.startY)
    this.setPointerSession({ kind: 'drag' })
    this.handleDragMove(e, container)
    return true
  }

  /** 开始框选，坐标只在按下所在 Pane 内解释。 */
  private startSelectionMarquee(e: PointerEvent, container: HTMLElement): boolean {
    const pointer = resolveDrawingLocation(e, container, this.adapter)
    if (!pointer) return false
    this.setPointerSession({
      kind: 'marquee',
      marquee: {
        paneId: pointer.paneId,
        start: { x: pointer.x, y: pointer.y },
        end: { x: pointer.x, y: pointer.y },
      },
    })
    this.adapter.requestDraw?.()
    return true
  }

  /** 更新框选末端；跨 Pane 时保持起始 Pane 的框选范围。 */
  private handleSelectionMarqueeMove(e: PointerEvent, container: HTMLElement): boolean {
    const session = this.pointerSessionSignal.peek()
    if (session.kind !== 'marquee') return false
    const marquee = session.marquee
    const pointer = resolveDrawingLocation(e, container, this.adapter)
    if (pointer?.paneId === marquee.paneId) {
      marquee.end = { x: pointer.x, y: pointer.y }
      this.adapter.requestDraw?.()
    }
    return true
  }

  /** 提交框选命中的图元，按 Ctrl 多选规则切换其选中状态。 */
  private commitSelectionMarquee(marquee: DrawingSelectionMarquee): void {
    if (!hasSelectionMarqueeArea(marquee)) {
      this.clearSelection()
      return
    }

    const candidates = this.getSelectableDrawings(marquee.paneId).filter((drawing) =>
      drawingIntersectsSelectionMarquee(drawing, marquee, this.hitTester, this.adapter),
    )
    if (candidates.length === 0) return

    this.toggleSelected(candidates)
  }

  /** 取消当前指针会话并清理其临时渲染覆盖。 */
  private resetPointerSession(requestDraw = true): void {
    const session = this.pointerSessionSignal.peek()
    this.setPointerSession({ kind: 'idle' })
    this.pointerSnap = null
    if (session.kind === 'drag') {
      this.sessionOverlay.clearDragOverride()
      this.dragHandler.endDrag()
    } else if (session.kind === 'duplicate-pending') {
      this.adapter.unfreezeHoverTarget?.()
    } else if (session.kind === 'place-drag') {
      this.sessionOverlay.removePreview()
    }
    if (requestDraw) this.adapter.requestDraw?.()
  }

  /** 拖拽放置的移动：只更新预览，不读数据、不写文档。 */
  private handlePlaceDragMove(e: PointerEvent, container: HTMLElement): boolean {
    const session = this.pointerSessionSignal.peek()
    if (session.kind !== 'place-drag') return false
    const pointer = resolveDrawingPointer(e, container, this.adapter, {
      snapToSlot: true,
      clampPaneId: session.origin.paneId,
    })
    this.pointerSnap = toSnapIndicator(pointer)
    if (!pointer) {
      this.sessionOverlay.removePreview()
      return false
    }
    const preview = this.previewRenderer.buildPreview(
      session.tool,
      [session.origin],
      pointer,
      session.origin.paneId,
      this.adapter.getDrawingWorkspaceId(),
      this.adapter.getDrawingSymbolKey(),
    )
    if (!preview) {
      this.sessionOverlay.removePreview()
      return false
    }
    this.sessionOverlay.setPreview(preview)
    return true
  }

  /** 拖拽放置的抬起：越过阈值才提交，纯点击取消并保留当前工具。 */
  private finishPlaceDrag(
    e: PointerEvent,
    container: HTMLElement,
    session: Extract<DrawingPointerSession, { kind: 'place-drag' }>,
  ): void {
    this.sessionOverlay.removePreview()
    const pointer = resolveDrawingPointer(e, container, this.adapter, {
      snapToSlot: true,
      clampPaneId: session.origin.paneId,
    })
    if (!pointer) {
      this.adapter.requestDraw?.()
      return
    }
    const dx = pointer.x - session.origin.x
    const dy = pointer.y - session.origin.y
    if (dx * dx + dy * dy < DRAG_START_SLOP_PX ** 2) {
      this.adapter.requestDraw?.()
      return
    }
    this.completeDrawing(session.tool, session.origin.paneId, [session.origin, pointer])
  }

  /** 更新拖拽会话的整组临时覆盖；落点约束与绘制路径同源（Shift 锁角、Ctrl 取反），仅锚点拖拽生效。 */
  private handleDragMove(e: PointerEvent, container: HTMLElement): boolean {
    const draggingIds = this.dragHandler.getDraggingDrawingIds()
    if (draggingIds.some((id) => this.sessionOverlay.getById(id) === undefined)) {
      this.resetPointerSession()
      return false
    }
    const updated = this.dragHandler.handleDragMove(
      e,
      container,
      this.adapter,
      this.resolvePlacementModifiers(e, this.dragHandler.getAngleLockOrigin(this.adapter)),
    )
    if (!updated) return false
    this.sessionOverlay.setDragOverrides(updated)
    return true
  }

  private setSelected(drawings: ReadonlyArray<DrawingObject>) {
    this.setSelectedIds(drawings.map((drawing) => drawing.id))
  }

  /** 将选中 ID 写回唯一状态。 */
  private setSelectedIds(ids: ReadonlyArray<string>): void {
    this.adapter.setSelectedDrawingIds(ids)
  }

  /** 清空当前选择；光标和框选的空白点击共用此入口。 */
  private clearSelection(): void {
    this.setSelectedIds(clearDrawingSelection())
  }

  /** 按 Ctrl 语义批量切换图元；同一图元不会重复处理。 */
  private toggleSelected(drawings: ReadonlyArray<DrawingObject>): void {
    this.setSelectedIds(
      toggleDrawingSelection(
        this.adapter.getSelectedDrawingIds(),
        drawings.map((drawing) => drawing.id),
      ),
    )
  }

  /** 一笔绘图的统一收尾：移除临时预览，再提交图元并决定是否保留工具。 */
  private completeDrawing(
    kind: DrawingKind,
    paneId: string,
    anchors: ReadonlyArray<ResolvedInteractionAnchor>,
  ): void {
    this.sessionOverlay.removePreview()
    // 工具切换会清空选中，必须在创建（原子选中新图元）之前完成。
    if (!this.adapter.isContinuousDrawing()) this.adapter.setDrawingToolId(CURSOR_DRAWING_TOOL_ID)
    // 水平/垂直输入只保存自己拥有的轴；混合槽位工具（如 position）按输入槽位逐位裁剪。
    const spec = requireDrawingType(kind).anchorSpec()
    this.adapter.createDrawing({
      kind,
      paneId,
      anchors: anchors.map((anchor, index) => {
        const storage = spec.inputs[index]?.storage
        if (storage === 'horizontal') return { price: anchor.price }
        if (storage === 'vertical') return { timestamp: anchor.time }
        return { timestamp: anchor.time, price: anchor.price }
      }),
      style: drawingKindDefaultStyle(kind),
    })
  }
}
