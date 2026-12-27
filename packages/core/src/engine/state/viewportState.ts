/**
 * 视口状态：导航意图与有效容器测量的唯一所有者。
 *
 * 导航只能经领域命令改变；测量观察只决定投影是否可用。所有像素几何都是从
 * 「导航 + 测量 + 数据」纯投影出来的结果，模块不保存几何副本。
 */

import type { TimeShareRange } from '../../data/provider/types.js'
import {
  batch,
  computed,
  createSubState,
  type ReadonlySignal,
} from '../../foundation/reactivity/signal.js'
import { type ChartDataView, ChartDataViewId } from '../../foundation/types/chartView.js'
import type { ChartSeriesDatum } from '../../foundation/types/price.js'
import type { MarketSessionConfig } from '../../foundation/utils/sessionTimeLabels.js'
import type { Viewport, ViewportState } from '../chart/index.js'
import { SCALE_X_STRATEGIES } from '../scale/index.js'
import {
  clampNavigation,
  initialNavigation,
  leftSlotOfSnapshot,
  type PlotNavigation,
  type ProjectPlotInput,
  projectPlot,
} from '../viewport/navigation.js'
import type { VisibleRange } from '../viewport/viewport.js'
import type { ZoomConfigBase } from '../viewport/zoom.js'

/** 有效容器测量；没有布局盒时由 null 表示，不使用零尺寸哨兵。 */
export interface ViewportMeasurement {
  readonly width: number
  readonly height: number
  readonly preciseDpr: number
}

/** 布局所需的有效绘制尺寸；没有有效测量时为 null。 */
export interface ViewportLayout {
  readonly viewWidth: number
  readonly viewHeight: number
  readonly plotWidth: number
  readonly plotHeight: number
  readonly dpr: number
}

/** 钳制 effective DPR，避免超出 MAX_CANVAS_PIXELS 上限。 */
export function clampDpr(
  viewWidth: number,
  viewHeight: number,
  effectiveDpr: number,
  maxCanvasPixels = 16 * 1024 * 1024,
): number {
  if (viewWidth * effectiveDpr * (viewHeight * effectiveDpr) > maxCanvasPixels) {
    return Math.sqrt(maxCanvasPixels / (viewWidth * viewHeight))
  }
  return effectiveDpr
}

/** 根据 preciseDpr 与 window.devicePixelRatio 计算 effective DPR。 */
export function getEffectiveDprLogic(preciseDpr: number): number {
  if (typeof navigator !== 'undefined' && navigator.userAgent.includes('Electron')) {
    return Math.max(1, (typeof window !== 'undefined' ? window.devicePixelRatio : 1) || 1)
  }
  if (preciseDpr > 0) return preciseDpr
  const dpr = Math.round((typeof window !== 'undefined' ? window.devicePixelRatio : 1) * 64) / 64
  return Math.max(1, dpr || 1)
}

/** 解析测量输入；只有完整有效尺寸才构成测量事实。 */
export function parseViewportMeasurement(
  width: number,
  height: number,
  preciseDpr: number,
): ViewportMeasurement | null {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return null
  return Object.freeze({
    width,
    height,
    preciseDpr: Number.isFinite(preciseDpr) && preciseDpr > 0 ? preciseDpr : 0,
  })
}

/** 视口模块的响应式输入；全部来自已提交状态。 */
export interface ViewportSignalDeps {
  geometry$: ReadonlySignal<{ bottomAxisHeight: number; gapRatio: number }>
  dataLength$: ReadonlySignal<number>
  dataView$: ReadonlySignal<ChartDataView>
  data$: ReadonlySignal<ReadonlyArray<ChartSeriesDatum>>
  marketSession$: ReadonlySignal<MarketSessionConfig | null>
  timeShareRange$: ReadonlySignal<TimeShareRange | null>
  zoom$: ReadonlySignal<ZoomConfigBase>
  initialZoomLevel: number
}

/** 创建视口状态模块。 */
export function createViewportState(deps: ViewportSignalDeps) {
  const initial = initialNavigation(deps.initialZoomLevel)
  const { signals, readonly } = createSubState({
    navigation: {
      [ChartDataViewId.KLine]: initial,
      [ChartDataViewId.TimeShare]: initial,
      [ChartDataViewId.FiveDayTimeShare]: initial,
    } as Readonly<Record<ChartDataView, PlotNavigation>>,
    measurement: null as ViewportMeasurement | null,
  })

  const layout = computed<ViewportLayout | null>(() => {
    const measured = readonly.measurement()
    if (!measured) return null
    const width = measured.width
    const height = measured.height
    const effective = getEffectiveDprLogic(measured.preciseDpr)
    return {
      viewWidth: width,
      viewHeight: height,
      plotWidth: Math.round(width),
      plotHeight: Math.round(height) - deps.geometry$().bottomAxisHeight,
      dpr: clampDpr(width, height, effective),
    }
  })
  const viewWidth = computed(() => layout()?.viewWidth ?? null)
  const viewHeight = computed(() => layout()?.viewHeight ?? null)
  const dpr = computed(() => layout()?.dpr ?? null)
  const plotWidth = computed(() => layout()?.plotWidth ?? null)
  const plotHeight = computed(() => layout()?.plotHeight ?? null)

  const navigation = computed(() => readonly.navigation()[deps.dataView$()])

  /** 唯一投影输入；测量不可用时 geometry 为 null。 */
  const projectionInput = computed<ProjectPlotInput>(() => {
    const measured = layout()
    return {
      view: deps.dataView$(),
      navigation: navigation(),
      geometry: measured ? { width: measured.plotWidth, dpr: measured.dpr } : null,
      data: deps.data$(),
      dataLength: deps.dataLength$(),
      marketSession: deps.marketSession$(),
      timeShareRange: deps.timeShareRange$(),
      gapRatio: deps.geometry$().gapRatio,
      zoom: deps.zoom$(),
    }
  })

  const projected = computed(() => projectPlot(projectionInput()))
  const viewSnapshot = computed(() => projected()?.snapshot ?? null)
  const viewport = computed<Viewport | null>(() => {
    const currentLayout = layout()
    const snapshot = viewSnapshot()
    if (!currentLayout || !snapshot) return null
    return {
      viewWidth: currentLayout.viewWidth,
      viewHeight: currentLayout.viewHeight,
      plotWidth: currentLayout.plotWidth,
      plotHeight: currentLayout.plotHeight,
      dpr: currentLayout.dpr,
      scrollLeft: snapshot.scroll,
    }
  })
  const viewportState = computed<ViewportState | null>(() => {
    const current = projected()
    const currentLayout = layout()
    if (!current || !currentLayout) return null
    const snapshot = current.snapshot
    return {
      zoomLevel: current.level,
      plotWidth: currentLayout.plotWidth,
      plotHeight: currentLayout.plotHeight,
      dpr: currentLayout.dpr,
      visibleFrom: snapshot.range.start,
      visibleTo: snapshot.range.end,
      kWidth: snapshot.kWidth,
      kGap: snapshot.kGap,
    }
  })

  /** 提交导航；相同目标不写状态。 */
  const commit = (next: PlotNavigation): boolean => {
    const view = deps.dataView$.peek()
    const candidate = clampNavigation(next, deps.zoom$.peek())
    if (!candidate) return false
    const navigationMap = readonly.navigation.peek()
    if (sameNavigation(navigationMap[view], candidate)) return false
    signals.navigation.set({ ...navigationMap, [view]: candidate })
    return true
  }

  /** 把请求槽位按当前有效投影收敛到可见边界，再提交。 */
  const commitMeasuredSlots = (
    slot: number,
    zoomLevel: number,
    sessionSlotWidth: number | null,
  ): boolean => {
    const input = projectionInput.peek()
    const candidate = clampNavigation(
      { kind: 'slots', slot, zoomLevel, sessionSlotWidth },
      deps.zoom$.peek(),
    )
    if (!candidate || candidate.kind !== 'slots') return false
    const projectedCandidate = projectPlot({ ...input, navigation: candidate })
    if (!projectedCandidate) return false
    return commit({
      ...candidate,
      slot: leftSlotOfSnapshot(projectedCandidate.snapshot),
    })
  }

  const commands = {
    /** 设定一个声明式时间窗口；不依赖当前测量。 */
    showTimeWindow(fromTime: number, toTime: number): boolean {
      return commit({ kind: 'time', fromTime, toTime })
    },

    /** 贴住最新端。 */
    followLatest(zoomLevel: number): boolean {
      return commit({ kind: 'latest', zoomLevel })
    },

    /** 设定精确槽位与缩放；测量恢复后由投影重新夹取。 */
    setSlots(slot: number, zoomLevel: number, sessionSlotWidth: number | null = null): boolean {
      return commit({ kind: 'slots', slot, zoomLevel, sessionSlotWidth })
    },

    /** 用户平移：像素位置是手势坐标，必须由有效投影换算为槽位意图。 */
    panTo(scroll: number): boolean {
      if (!Number.isFinite(scroll)) return false
      const current = projected.peek()
      const nav = navigation.peek()
      if (!current?.snapshot.capabilities.allowPan) return false
      const grid = current.snapshot.grid
      if (!(grid.step > 0)) return false
      const slot = (scroll - grid.origin) / grid.step
      const input = projectionInput.peek()
      const target = clampNavigation(
        {
          kind: 'slots',
          slot,
          zoomLevel: current.level,
          sessionSlotWidth: nav.kind === 'slots' ? nav.sessionSlotWidth : null,
        },
        deps.zoom$.peek(),
      )
      if (!target || target.kind !== 'slots') return false
      const projectedTarget = projectPlot({ ...input, navigation: target })
      if (!projectedTarget) return false
      if (projectedTarget.snapshot.scroll === current.snapshot.scroll) return false
      return commit({
        ...target,
        slot: leftSlotOfSnapshot(projectedTarget.snapshot),
      })
    },

    /** 围绕指定槽位和屏幕 X 缩放；几何换算全部留在视口所有者内部。 */
    zoomAround(zoomLevel: number, anchorSlot: number, anchorX: number): boolean {
      if (!Number.isFinite(zoomLevel) || !Number.isFinite(anchorSlot) || !Number.isFinite(anchorX))
        return false
      const current = projected.peek()
      if (!current) return false
      const nav = navigation.peek()
      const sessionSlotWidth = nav.kind === 'slots' ? nav.sessionSlotWidth : null
      const candidate = clampNavigation(
        { kind: 'slots', slot: 0, zoomLevel, sessionSlotWidth },
        deps.zoom$.peek(),
      )
      if (!candidate || candidate.kind !== 'slots') return false
      const reference = projectPlot({ ...projectionInput.peek(), navigation: candidate })
      if (!reference || !(reference.snapshot.grid.step > 0)) return false
      const slot = anchorSlot - anchorX / reference.snapshot.grid.step
      return commitMeasuredSlots(slot, candidate.zoomLevel, sessionSlotWidth)
    },

    /** 修改缩放；时间窗口在有效投影下物化为槽位意图，未测量时拒绝。 */
    setZoomLevel(zoomLevel: number): boolean {
      if (!Number.isFinite(zoomLevel)) return false
      const nav = navigation.peek()
      if (nav.kind === 'latest') return commit({ ...nav, zoomLevel })
      const current = projected.peek()
      if (!current) return false
      return commitMeasuredSlots(
        leftSlotOfSnapshot(current.snapshot),
        zoomLevel,
        nav.kind === 'slots' ? nav.sessionSlotWidth : null,
      )
    },

    /** 左侧插入历史数据：只有槽位意图需要随数据序号平移。 */
    historyPrepended(count: number): boolean {
      if (!Number.isInteger(count) || count <= 0) return false
      const nav = navigation.peek()
      if (nav.kind !== 'slots') return false
      return commit({ ...nav, slot: nav.slot + count })
    },

    /** 唯一的测量入口；无效观察归为不可用，与导航完全解耦。 */
    observeMeasurement(measurement: ViewportMeasurement | null): void {
      const next = measurement
        ? parseViewportMeasurement(measurement.width, measurement.height, measurement.preciseDpr)
        : null
      const current = signals.measurement.peek()
      if (sameMeasurement(current, next)) return
      batch(() => signals.measurement.set(next))
    },
  }

  return {
    readonly: {
      /** 当前可写导航意图；只读暴露给投影与诊断。 */
      navigation,
      measurement: readonly.measurement,
      layout,
      viewWidth,
      viewHeight,
      plotWidth,
      plotHeight,
      dpr,
      projected,
      viewSnapshot,
      viewport,
      viewportState,
      /** 生效的缩放级别；没有投影时为 null。 */
      zoomLevel: computed(() => projected()?.level ?? null),
      contentWidth: computed(() => viewSnapshot()?.contentWidth ?? null),
      leftLoadBufferWidth: computed(() => viewSnapshot()?.domOffset ?? null),
      maxScrollLeft: computed(() => {
        const snapshot = viewSnapshot()
        return snapshot ? Math.max(0, snapshot.contentWidth - snapshot.viewportWidth) : null
      }),
      /** 世界滚动坐标；只有有效投影才有值。 */
      scroll: computed(() => viewSnapshot()?.scroll ?? null),
      /** 主 DOM 滚动容器的偏移，等于世界坐标加左侧加载缓冲。 */
      domScroll: computed(() => viewSnapshot()?.domScroll ?? null),
      kGap: computed(() => viewSnapshot()?.kGap ?? null),
      slotGrid: computed(() => viewSnapshot()?.grid ?? null),
      latestScroll: computed(() => {
        const snapshot = viewSnapshot()
        if (!snapshot) return null
        return SCALE_X_STRATEGIES[deps.dataView$()].latest(snapshot)
      }),
      /** 最新端离开可见区域，可执行回到最新。 */
      canScrollToLatest: computed(() => {
        const snapshot = viewSnapshot()
        return snapshot !== null && SCALE_X_STRATEGIES[deps.dataView$()].canScrollToLatest(snapshot)
      }),
      rawVisibleRange: computed<VisibleRange | null>(() => viewSnapshot()?.slotRange ?? null),
      visibleRange: computed<VisibleRange | null>(() => viewSnapshot()?.range ?? null),
      preciseDpr: computed(() => readonly.measurement()?.preciseDpr ?? null),
    },
    commands,
    dispose(): void {
      batch(() => {
        signals.measurement.set(null)
        signals.navigation.set({
          [ChartDataViewId.KLine]: initial,
          [ChartDataViewId.TimeShare]: initial,
          [ChartDataViewId.FiveDayTimeShare]: initial,
        })
      })
    },
  }
}

/** 比较两个导航目标是否等价。 */
function sameNavigation(left: PlotNavigation, right: PlotNavigation): boolean {
  if (left.kind !== right.kind) return false
  if (left.kind === 'time' && right.kind === 'time')
    return left.fromTime === right.fromTime && left.toTime === right.toTime
  if (left.kind === 'latest' && right.kind === 'latest') return left.zoomLevel === right.zoomLevel
  if (left.kind === 'slots' && right.kind === 'slots')
    return (
      left.slot === right.slot &&
      left.zoomLevel === right.zoomLevel &&
      left.sessionSlotWidth === right.sessionSlotWidth
    )
  return false
}

/** 比较两次测量是否相同。 */
function sameMeasurement(
  left: ViewportMeasurement | null,
  right: ViewportMeasurement | null,
): boolean {
  if (left === right) return true
  if (!left || !right) return false
  return (
    left.width === right.width &&
    left.height === right.height &&
    left.preciseDpr === right.preciseDpr
  )
}

export type ViewportStateModule = ReturnType<typeof createViewportState>
export type { PlotNavigation }
