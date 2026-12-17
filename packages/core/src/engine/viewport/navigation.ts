/**
 * 视口导航契约与纯投影。
 *
 * 导航只保存三种意图：时间窗口、贴住最新端、某个槽位与缩放的绝对组合。
 * 槽位坐标是逻辑槽位而非像素，因此数据前插和容器尺寸变化都不需要改写导航。
 * 投影只在有有效测量时产出结果，不制造兜底几何。
 */

import type { TimeShareRange } from '../../data/provider/types.js'
import type { ChartDataView } from '../../foundation/types/chartView.js'
import type { ChartSeriesDatum } from '../../foundation/types/price.js'
import type { MarketSessionConfig } from '../../foundation/utils/sessionTimeLabels.js'
import { SCALE_X_STRATEGIES, type ScaleXInput, type ScaleXSnapshot } from '../scale/index.js'
import { projectTimeRange } from './timeNavigation.js'
import { kGapFromKWidth, type ZoomConfigBase, zoomLevelToKWidth } from './zoom.js'

/** 精确槽位导航；左缘位置以逻辑槽位表示，与像素几何无关。 */
export interface SlotNavigation {
  readonly kind: 'slots'
  /** 视口左缘的逻辑槽位坐标。 */
  readonly slot: number
  readonly zoomLevel: number
  /** 分时每个交易槽的宽度；K 线视图恒为 null。 */
  readonly sessionSlotWidth: number | null
}

/** 贴住最新端；位置在投影时按当前宽度解算。 */
export interface LatestNavigation {
  readonly kind: 'latest'
  readonly zoomLevel: number
}

/** 装满一个时间窗口；缩放由窗口根数派生。 */
export interface TimeNavigation {
  readonly kind: 'time'
  readonly fromTime: number
  readonly toTime: number
}

/** 单个数据视图的导航目标。 */
export type PlotNavigation = SlotNavigation | LatestNavigation | TimeNavigation

/** 有效测量几何；只有宽高均为正且有限的观察才能构成测量。 */
export interface PlotGeometry {
  readonly width: number
  readonly dpr: number
}

/** 一次投影的结果：视图策略快照、生效的 K 线宽度与缩放级别。 */
export interface ProjectedPlot {
  readonly snapshot: ScaleXSnapshot
  readonly kWidth: number
  readonly level: number
}

/** 初始导航：贴住最新端并使用配置的初始缩放。 */
export function initialNavigation(zoomLevel: number): PlotNavigation {
  return Object.freeze({ kind: 'latest' as const, zoomLevel })
}

/** 把导航收敛到合法范围；非法输入直接拒绝，不做静默替换。 */
export function clampNavigation(
  navigation: PlotNavigation,
  zoom: ZoomConfigBase,
): PlotNavigation | null {
  if (navigation.kind === 'time') {
    const { fromTime, toTime } = navigation
    if (!Number.isFinite(fromTime) || !Number.isFinite(toTime) || toTime < fromTime) return null
    return Object.freeze({ kind: 'time' as const, fromTime, toTime })
  }
  if (!Number.isFinite(navigation.zoomLevel)) return null
  const zoomLevel = Math.max(1, Math.min(zoom.zoomLevelCount, navigation.zoomLevel))
  if (navigation.kind === 'latest') return Object.freeze({ kind: 'latest' as const, zoomLevel })
  if (!Number.isFinite(navigation.slot)) return null
  const sessionSlotWidth = navigation.sessionSlotWidth
  return Object.freeze({
    kind: 'slots' as const,
    slot: navigation.slot,
    zoomLevel,
    sessionSlotWidth:
      typeof sessionSlotWidth === 'number' && sessionSlotWidth > 0 ? sessionSlotWidth : null,
  })
}

/** 纯投影输入：导航目标、有效测量和已提交数据。 */
export interface ProjectPlotInput {
  readonly view: ChartDataView
  readonly navigation: PlotNavigation
  readonly geometry: PlotGeometry | null
  readonly data: ReadonlyArray<ChartSeriesDatum>
  readonly dataLength: number
  readonly marketSession: MarketSessionConfig | null
  readonly timeShareRange: TimeShareRange | null
  readonly gapRatio: number
  readonly zoom: ZoomConfigBase
}

/** 时间窗口在给定尺寸下解析出的槽位导航；无法解算时为 null。 */
export function timeWindowToSlots(
  bars: ReadonlyArray<{ readonly timestamp: number }>,
  fromTime: number,
  toTime: number,
  geometry: { readonly plotWidth: number; readonly dpr: number; readonly gapRatio: number },
  zoom: ZoomConfigBase,
): SlotNavigation | null {
  const frame = projectTimeRange(bars, fromTime, toTime, {
    plotWidth: geometry.plotWidth,
    gapRatio: geometry.gapRatio,
    minKWidth: zoom.minKWidth,
    maxKWidth: zoom.maxKWidth,
    zoomLevelCount: zoom.zoomLevelCount,
  })
  if (!frame) return null
  return Object.freeze({
    kind: 'slots' as const,
    slot: frame.anchorSlot,
    zoomLevel: frame.level,
    sessionSlotWidth: null,
  })
}

/** 由视图策略构造横轴输入。 */
function scaleInput(
  input: ProjectPlotInput,
  width: number,
  dpr: number,
  kWidth: number,
  sessionSlotWidth: number | null,
  scroll: number,
): ScaleXInput {
  return {
    view: input.view,
    width,
    dpr,
    kWidth,
    kGapRatio: input.gapRatio,
    sessionSlotWidth,
    data: input.data,
    dataLength: input.dataLength,
    marketSession: input.marketSession,
    timeShareRange: input.timeShareRange,
    scroll,
  }
}

/** 把逻辑槽位左缘换算为指定缩放下的像素滚动坐标。 */
function slotScroll(
  input: ProjectPlotInput,
  width: number,
  dpr: number,
  kWidth: number,
  sessionSlotWidth: number | null,
  slot: number,
): { scroll: number; base: ScaleXInput } {
  const base = scaleInput(input, width, dpr, kWidth, sessionSlotWidth, 0)
  const strategy = SCALE_X_STRATEGIES[input.view]
  const reference = strategy.project(base)
  return { scroll: reference.grid.origin + slot * reference.grid.step, base }
}

/**
 * 把导航目标投影成槽位几何。
 *
 * 没有有效测量或时间窗口无法解算时不产出结果；调用方不得用默认值补齐。
 */
export function projectPlot(input: ProjectPlotInput): ProjectedPlot | null {
  const { geometry } = input
  if (!geometry || !(geometry.width > 0) || !(geometry.dpr > 0)) return null
  const { width, dpr } = geometry
  const strategy = SCALE_X_STRATEGIES[input.view]
  const navigation = input.navigation

  if (navigation.kind === 'time') {
    const resolved = timeWindowToSlots(
      input.data,
      navigation.fromTime,
      navigation.toTime,
      { plotWidth: width, dpr, gapRatio: input.gapRatio },
      input.zoom,
    )
    if (!resolved) return null
    const kWidth = zoomLevelToKWidth(resolved.zoomLevel, input.zoom)
    const { scroll, base } = slotScroll(input, width, dpr, kWidth, null, resolved.slot)
    return {
      snapshot: strategy.project({ ...base, scroll }),
      kWidth,
      level: resolved.zoomLevel,
    }
  }

  const kWidth = zoomLevelToKWidth(navigation.zoomLevel, input.zoom)
  if (navigation.kind === 'slots') {
    const { scroll, base } = slotScroll(
      input,
      width,
      dpr,
      kWidth,
      navigation.sessionSlotWidth,
      navigation.slot,
    )
    return {
      snapshot: strategy.project({ ...base, scroll }),
      kWidth,
      level: navigation.zoomLevel,
    }
  }

  const base = scaleInput(input, width, dpr, kWidth, null, 0)
  const initial = strategy.project(base)
  const latest = strategy.latest(initial)
  return {
    snapshot: latest === null ? initial : strategy.project({ ...base, scroll: latest }),
    kWidth,
    level: navigation.zoomLevel,
  }
}

/** 读取投影快照左缘的逻辑槽位；用于把像素意图转换为导航槽位。 */
export function leftSlotOfSnapshot(snapshot: ScaleXSnapshot): number {
  return (snapshot.scroll - snapshot.grid.origin) / snapshot.grid.step
}
