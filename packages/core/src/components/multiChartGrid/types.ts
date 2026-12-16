/**
 * 同屏多图分屏协调器（MultiChartGridController）对外契约：
 * 定义宫格拓扑、四项跨窗格联动开关、时间戳十字线广播事件与持久化适配器接口。
 */
import type { ReadonlySignal } from '@/foundation/reactivity/index.js'

/** 受支持的同屏分屏宫格拓扑标识。 */
export type MultiChartTopology = '1x1' | '1x2' | '2x1' | '1+2' | '2x2' | '2x3' | '2x4'

/**
 * 一套宫格的网格描述；主图固定在左上角，其余窗格按行优先自动填充。
 *
 * 窗格总数由 `columns * rows - (primaryRowSpan - 1)` 派生，不再单独声明。
 */
export interface TopologyGrid {
  readonly columns: number
  readonly rows: number
  /** 主图占用的行数；`1+2` 为 2，其余为 1。 */
  readonly primaryRowSpan: number
}

/** 跨窗格选择性联动开关集合。 */
export interface ChartSyncFlags {
  readonly symbol: boolean
  readonly interval: boolean
  readonly crosshair: boolean
  readonly timeRange: boolean
}

/** 跨窗格按绝对时间戳广播的十字线位置（携带源窗格 ID 防止环回递归）。 */
export interface CrosshairTimestampBroadcast {
  readonly sourceCellId: string
  readonly timestamp: number
}

/** 帧几何的最小结构；与 ChartFrameGeometry 结构兼容，组件层不依赖渲染模块。 */
export interface VisibleFrameGeometry {
  readonly range: { readonly start: number; readonly end: number }
  readonly kLineCenters: ReadonlyArray<number>
  readonly data: ReadonlyArray<{ readonly timestamp: number }>
}

/** 单个分屏宫格模板的展示与网格元数据。 */
export interface TopologyOption {
  readonly id: MultiChartTopology
  readonly label: string
  readonly shortLabel: string
  readonly grid: TopologyGrid
}

/** 可持久化的分屏拓扑与同步配置快照。 */
export interface MultiChartGridSnapshot {
  readonly topology: MultiChartTopology
  readonly sync: ChartSyncFlags
}

/** 外部存储适配器（如浏览器 localStorage 或桌面归档）。 */
export interface MultiChartGridPersistence {
  load(): Partial<MultiChartGridSnapshot> | null
  save(snapshot: MultiChartGridSnapshot): void
}

/** 框架无关的多图分屏状态协调器。 */
export interface MultiChartGridController {
  readonly topology: ReadonlySignal<MultiChartTopology>
  readonly sync: ReadonlySignal<ChartSyncFlags>
  readonly activeCellId: ReadonlySignal<string>
  readonly maximizedCellId: ReadonlySignal<string | null>
  readonly paneCount: ReadonlySignal<number>
  readonly secondaryCellIds: ReadonlySignal<ReadonlyArray<string>>
  readonly crosshairBroadcast: ReadonlySignal<CrosshairTimestampBroadcast | null>
  setTopology(next: MultiChartTopology): void
  toggleSync(key: keyof ChartSyncFlags): void
  focusCell(cellId: string): void
  toggleMaximize(cellId?: string): void
  broadcastCrosshair(sourceCellId: string, timestamp: number | null): void
}
