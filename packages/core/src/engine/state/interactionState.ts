/** 交互业务态模块：十字线、悬停、拖拽与区间选择等状态，供 StateKernel 统一持有。 */
import {
  batch,
  computed,
  createSubState,
  type ReadonlySignal,
} from '../../foundation/reactivity/signal.js'
import type { DrawingDragCursor } from '../drawing/handles/types.js'

/**
 * 指针悬停的绘图拖拽目标，与命中结果的目标类型一致，`none` 表示没有悬停在任何可拖拽图元上：
 * `anchor` 锚点、`line-handle` 线段中点手柄、`all` 线身（可整体拖拽）。
 * 光标不在这里推导：命中结果自带 {@link DrawingDragCursor}，宿主直接透传。
 */
export type DrawingHoverTarget = 'none' | 'anchor' | 'line-handle' | 'all'

/** 绘图悬停命中：目标语义 + 该目标拖动时使用的光标。 */
export interface DrawingHoverHit {
  readonly target: DrawingHoverTarget
  readonly cursor: DrawingDragCursor
}

export interface InteractionSnapshot {
  crosshairPos: { x: number; y: number } | null
  crosshairIndex: number | null
  crosshairPrice: number | null
  /** 锁定的垂直光标；跨周期按时间重新投影，不属于瞬时交互状态。 */
  crosshairLock: CrosshairLock | null
  hoveredIndex: number | null
  activePaneId: string | null
  tooltipPos: { x: number; y: number }
  isDragging: boolean
  isResizingPaneBoundary: boolean
  isHoveringPaneBoundary: boolean
  hoveredPaneBoundaryId: string | null
  /** 指针是否悬停在任一轴带上；左右两侧共用。 */
  isHoveringAxis: boolean
  /** 指针命中的轴身份；不在轴列内时为 null。 */
  hoveredAxisId: string | null
  /** 指针悬停的绘图拖拽目标；没有悬停在任何可拖拽图元上时为 `none`。 */
  drawingHoverTarget: DrawingHoverTarget
  /** 悬停目标对应的光标；没有悬停任何目标时为 null，宿主直接透传。 */
  drawingHoverCursor: DrawingDragCursor | null
}

export type DragMode = 'pan' | 'resize-separator' | 'scale-price' | 'explore'

/** 拖拽会话：同一时刻只能处于一种模式；绘图元拖拽冻结自己的命中目标。 */
export type DragSession =
  | { readonly kind: DragMode }
  | { readonly kind: 'drawing'; readonly target: DrawingHoverHit }

/** 交互状态读取的有效范围与几何均为可空投影，不保存兜底值。 */
export interface InteractionDeps {
  visibleRange$: ReadonlySignal<{ start: number; end: number } | null>
  scroll$: ReadonlySignal<number | null>
  dpr$: ReadonlySignal<number | null>
  scheduleDraw: (level?: unknown) => void
}

/**
 * 锁定垂直光标的来源：K 线时间戳 + 锁定当时序列的常规槽距。
 *
 * 时间戳让锁定跨周期、跨数据前置插入保持稳定；槽距用于判断目标周期更粗还是更细。
 * 屏幕坐标不保存，每帧由时间投影现算。
 */
export interface CrosshairLock {
  readonly timestamp: number
  readonly intervalMs: number
}

/**
 * 交互快照的空态（无指针、无拖拽）。
 * 供渲染/宿主测试构造初始 signal 使用，避免手抄字段而在新增字段时静默漏掉。
 */
export function createIdleInteractionSnapshot(): InteractionSnapshot {
  return {
    crosshairPos: null,
    crosshairIndex: null,
    crosshairPrice: null,
    crosshairLock: null,
    hoveredIndex: null,
    activePaneId: null,
    tooltipPos: { x: 0, y: 0 },
    isDragging: false,
    isResizingPaneBoundary: false,
    isHoveringPaneBoundary: false,
    hoveredPaneBoundaryId: null,
    isHoveringAxis: false,
    hoveredAxisId: null,
    drawingHoverTarget: 'none',
    drawingHoverCursor: null,
  }
}

/** 快照字段清单从空态派生，新增字段时无需再维护第二份列表。 */
const INTERACTION_SNAPSHOT_KEYS = Object.keys(createIdleInteractionSnapshot()) as ReadonlyArray<
  keyof InteractionSnapshot
>

/** 快照是否逐字段相等；引用相等即视为未变化。 */
function sameInteractionSnapshot(left: InteractionSnapshot, right: InteractionSnapshot): boolean {
  return INTERACTION_SNAPSHOT_KEYS.every((key) => left[key] === right[key])
}

export interface RangeSelectionState {
  readonly startTimestamp: number | null
  readonly endTimestamp: number | null
  readonly isDragging: boolean
}

/**
 * 交互业务态（kernel）。
 * 帧几何 kLinePositions/centers/kWidth 不在此模块，由 InteractionController 私有持有。
 */
export function createInteractionState(_deps: InteractionDeps) {
  const { signals, readonly } = createSubState({
    crosshairPos: null as { x: number; y: number } | null,
    crosshairPrice: null as number | null,
    /** 由 controller 在 flush hover 时写入，不再从几何 signal 推导 */
    crosshairIndex: null as number | null,
    /** 锁定竖线来源；数据/周期切换后保留，只有显式解锁和 dispose 清除。 */
    crosshairLock: null as CrosshairLock | null,
    hoveredIndex: null as number | null,
    activePaneId: null as string | null,
    drag: null as DragSession | null,
    hoveredSeparatorUpperPaneId: null as string | null,
    hoveredAxisId: null as string | null,
    tooltipPos: { x: 0, y: 0 },
    /** 实时绘图悬停命中；拖拽会话存在时由快照投影选择会话目标。 */
    hoveredDrawing: null as DrawingHoverHit | null,
    rangeSelection: Object.freeze({
      startTimestamp: null,
      endTimestamp: null,
      isDragging: false,
    }) as RangeSelectionState,
  })

  // ── 带引用缓存的 interactionSnapshot ──
  let _cachedSnapshot: InteractionSnapshot | null = null
  const cachedInteractionSnapshot = computed<InteractionSnapshot>(() => {
    const crosshairPos = readonly.crosshairPos()
    const hoveredIndex = readonly.hoveredIndex()
    const drag = readonly.drag()
    const hoveredSep = readonly.hoveredSeparatorUpperPaneId()
    const hoveredAxisId = readonly.hoveredAxisId()
    // 拖拽会话拥有冻结目标；实时命中始终更新，投影只选择当前有效来源。
    const drawingHover = drag?.kind === 'drawing' ? drag.target : readonly.hoveredDrawing()
    const dragMode = drag?.kind ?? null

    const next: InteractionSnapshot = {
      crosshairPos,
      crosshairIndex: readonly.crosshairIndex(),
      crosshairPrice: readonly.crosshairPrice(),
      crosshairLock: readonly.crosshairLock(),
      hoveredIndex,
      activePaneId: readonly.activePaneId(),
      tooltipPos: readonly.tooltipPos(),
      isDragging: drag !== null,
      isResizingPaneBoundary: dragMode === 'resize-separator',
      isHoveringPaneBoundary: hoveredSep !== null,
      hoveredPaneBoundaryId: hoveredSep,
      isHoveringAxis: hoveredAxisId !== null,
      hoveredAxisId,
      drawingHoverTarget: drawingHover?.target ?? 'none',
      drawingHoverCursor: drawingHover?.cursor ?? null,
    }

    if (_cachedSnapshot && sameInteractionSnapshot(_cachedSnapshot, next)) {
      return _cachedSnapshot
    }
    _cachedSnapshot = next
    return next
  })

  const mergedReadonly = {
    ...readonly,
    isDragging: computed(() => readonly.drag() !== null),
    dragMode: computed<DragMode | null>(() => {
      const drag = readonly.drag()
      return drag && drag.kind !== 'drawing' ? drag.kind : null
    }),
    interactionSnapshot: cachedInteractionSnapshot,
    selectedRange: computed(() => {
      const selection = readonly.rangeSelection()
      if (selection.startTimestamp === null || selection.endTimestamp === null) return null
      return Object.freeze({
        from: Math.min(selection.startTimestamp, selection.endTimestamp),
        to: Math.max(selection.startTimestamp, selection.endTimestamp),
      })
    }),
  }

  /**
   * 清空全部瞬时交互信号；reset 与 dispose 共用同一份清单，避免两处漏改。
   * 锁定的垂直光标不是瞬时状态，不在此清空，由 `dispose` 或显式解锁处理。
   */
  function clearTransientSignals(): void {
    batch(() => {
      signals.crosshairPos.set(null)
      signals.crosshairPrice.set(null)
      signals.crosshairIndex.set(null)
      signals.hoveredIndex.set(null)
      signals.activePaneId.set(null)
      signals.drag.set(null)
      signals.hoveredSeparatorUpperPaneId.set(null)
      signals.hoveredAxisId.set(null)
      signals.tooltipPos.set({ x: 0, y: 0 })
      signals.hoveredDrawing.set(null)
      signals.rangeSelection.set(
        Object.freeze({ startTimestamp: null, endTimestamp: null, isDragging: false }),
      )
    })
  }

  return {
    readonly: mergedReadonly,

    actions: {
      /**
       * 更新十字线位置与价格。坐标结构相等时保留旧对象引用。
       * @param index 可选；传入时同步写入 crosshairIndex（与几何同帧）
       */
      updateCrosshair(
        pos: { x: number; y: number } | null,
        price: number | null,
        index?: number | null,
      ) {
        const prevPos = signals.crosshairPos.peek()
        const prevPrice = signals.crosshairPrice.peek()
        const prevIndex = signals.crosshairIndex.peek()
        const nextIndex = index === undefined ? prevIndex : index
        const posUnchanged =
          prevPos === pos ||
          (prevPos === null && pos === null) ||
          (prevPos !== null && pos !== null && prevPos.x === pos.x && prevPos.y === pos.y)
        if (posUnchanged && prevPrice === price && prevIndex === nextIndex) return
        batch(() => {
          if (!posUnchanged) signals.crosshairPos.set(pos)
          if (prevPrice !== price) signals.crosshairPrice.set(price)
          if (prevIndex !== nextIndex) signals.crosshairIndex.set(nextIndex)
        })
      },

      setCrosshairIndex(index: number | null) {
        if (signals.crosshairIndex.peek() === index) return
        signals.crosshairIndex.set(index)
      },

      /** 写入/解除锁定竖线；对象由调用方冻结，引用相等即视为未变。 */
      setCrosshairLock(lock: CrosshairLock | null) {
        if (signals.crosshairLock.peek() === lock) return
        signals.crosshairLock.set(lock)
      },

      updateHover(index: number | null, paneId: string | null) {
        batch(() => {
          signals.hoveredIndex.set(index)
          signals.activePaneId.set(paneId)
        })
      },

      setHoveredIndex(index: number | null) {
        signals.hoveredIndex.set(index)
      },

      setActivePaneId(paneId: string | null) {
        signals.activePaneId.set(paneId)
      },

      /** 开始一次交互拖拽；已存在会话时拒绝，避免覆盖进行中的手势。 */
      beginDrag(mode: DragMode): boolean {
        if (signals.drag.peek() !== null) return false
        signals.drag.set(Object.freeze({ kind: mode }))
        return true
      },

      /** 仅允许在已有非绘图拖拽会话内切换模式。 */
      transitionDragMode(mode: DragMode): boolean {
        const current = signals.drag.peek()
        if (!current || current.kind === 'drawing') return false
        if (current.kind === mode) return false
        signals.drag.set(Object.freeze({ kind: mode }))
        return true
      },

      /** 结束当前拖拽会话。 */
      endDrag(): void {
        if (signals.drag.peek() === null) return
        signals.drag.set(null)
      },

      /** 开始绘图元拖拽：会话冻结命中目标，实时悬停仍独立更新。 */
      beginDrawingDrag(target: DrawingHoverHit): boolean {
        if (signals.drag.peek() !== null) return false
        signals.drag.set(Object.freeze({ kind: 'drawing' as const, target }))
        return true
      },

      /** 结束绘图元拖拽会话。 */
      endDrawingDrag(): void {
        if (signals.drag.peek()?.kind !== 'drawing') return
        signals.drag.set(null)
      },

      setSeparatorHover(paneId: string | null) {
        signals.hoveredSeparatorUpperPaneId.set(paneId)
      },

      /** 指针命中的轴身份；轴列外为 null。 */
      setAxisHover(axisId: string | null) {
        signals.hoveredAxisId.set(axisId)
      },

      /** 设置实时绘图悬停命中；拖拽目标的冻结由快照投影选择，不压制实时事实。 */
      setDrawingHover(hit: DrawingHoverHit | null) {
        const prev = signals.hoveredDrawing.peek()
        if (prev === hit) return
        // 命中是每次 hover 新建的对象，值相同就不写，避免快照无谓变动。
        if (
          prev !== null &&
          hit !== null &&
          prev.target === hit.target &&
          prev.cursor === hit.cursor
        )
          return
        signals.hoveredDrawing.set(hit)
      },

      /**
       * 更新 tooltip 位置。位置未变时跳过写入。
       */
      updateTooltip(pos: { x: number; y: number }) {
        const prevPos = signals.tooltipPos.peek()
        if (prevPos.x === pos.x && prevPos.y === pos.y) return
        signals.tooltipPos.set(pos)
      },

      /** 开始区间选择。 */
      startRangeSelection(timestamp: number) {
        if (!Number.isFinite(timestamp)) return
        signals.rangeSelection.set(
          Object.freeze({ startTimestamp: timestamp, endTimestamp: timestamp, isDragging: true }),
        )
      },

      /** 更新区间选择终点。 */
      updateRangeSelection(timestamp: number) {
        if (!Number.isFinite(timestamp)) return
        const current = signals.rangeSelection.peek()
        if (current.startTimestamp === null) return
        signals.rangeSelection.set(Object.freeze({ ...current, endTimestamp: timestamp }))
      },

      /** 结束区间选择。 */
      finishRangeSelection(timestamp?: number) {
        const current = signals.rangeSelection.peek()
        if (current.startTimestamp === null) return
        const endTimestamp =
          timestamp !== undefined && Number.isFinite(timestamp) ? timestamp : current.endTimestamp
        signals.rangeSelection.set(Object.freeze({ ...current, endTimestamp, isDragging: false }))
      },

      /** 原子设置已确认的区间边界。 */
      setRangeSelection(startTimestamp: number, endTimestamp: number) {
        if (!Number.isFinite(startTimestamp) || !Number.isFinite(endTimestamp)) return
        signals.rangeSelection.set(
          Object.freeze({ startTimestamp, endTimestamp, isDragging: false }),
        )
      },

      /** 清除区间选择。 */
      clearRangeSelection() {
        signals.rangeSelection.set(
          Object.freeze({ startTimestamp: null, endTimestamp: null, isDragging: false }),
        )
      },

      reset() {
        clearTransientSignals()
      },
    },

    dispose() {
      signals.crosshairLock.set(null)
      clearTransientSignals()
    },
  }
}

export type InteractionStateModule = ReturnType<typeof createInteractionState>
