/**
 * 同屏多图分屏协调器（MultiChartGridController）实现：
 * 基于 Core Signal 管理 1/2/3/4/6/8 宫格状态、四项联动开关、单格最大化与跨周期时间戳十字线映射。
 */
import { KLinePeriod } from '@/data/provider/types.js'
import { asReadonlySignal, batch, computed, createSignal } from '@/foundation/reactivity/index.js'
import type {
  ChartSyncFlags,
  CrosshairTimestampBroadcast,
  MultiChartGridController,
  MultiChartGridPersistence,
  MultiChartTopology,
  TopologyGrid,
  TopologyOption,
  VisibleFrameGeometry,
} from '../types.js'

/** 标准分屏宫格模板清单；网格是唯一拓扑描述，窗格数由网格派生。 */
export const MULTI_CHART_TOPOLOGIES: ReadonlyArray<TopologyOption> = Object.freeze([
  {
    id: '1x1',
    label: '单图布局 (1)',
    shortLabel: '1',
    grid: { columns: 1, rows: 1, primaryRowSpan: 1 },
  },
  {
    id: '1x2',
    label: '双图并列 (1×2)',
    shortLabel: '1×2',
    grid: { columns: 2, rows: 1, primaryRowSpan: 1 },
  },
  {
    id: '2x1',
    label: '双图上下 (2×1)',
    shortLabel: '2×1',
    grid: { columns: 1, rows: 2, primaryRowSpan: 1 },
  },
  {
    id: '1+2',
    label: '主副三图 (1+2)',
    shortLabel: '1+2',
    grid: { columns: 2, rows: 2, primaryRowSpan: 2 },
  },
  {
    id: '2x2',
    label: '四宫格 (2×2)',
    shortLabel: '2×2',
    grid: { columns: 2, rows: 2, primaryRowSpan: 1 },
  },
  {
    id: '2x3',
    label: '六宫格 (2×3)',
    shortLabel: '2×3',
    grid: { columns: 3, rows: 2, primaryRowSpan: 1 },
  },
  {
    id: '2x4',
    label: '八宫格 (2×4)',
    shortLabel: '2×4',
    grid: { columns: 4, rows: 2, primaryRowSpan: 1 },
  },
])

/** 多周期共振默认副窗格周期序列（60m -> 15m -> 周线 -> 5m -> 30m -> 4h -> 月线）。 */
export const SECONDARY_DEFAULT_PERIODS: ReadonlyArray<KLinePeriod> = Object.freeze([
  KLinePeriod.Min60,
  KLinePeriod.Min15,
  KLinePeriod.Weekly,
  KLinePeriod.Min5,
  KLinePeriod.Min30,
  KLinePeriod.Hour4,
  KLinePeriod.Monthly,
])

/** 默认跨窗格同步配置：开启品种联动与时间戳十字线同步。 */
export const DEFAULT_CHART_SYNC_FLAGS: ChartSyncFlags = Object.freeze({
  symbol: true,
  interval: false,
  crosshair: true,
  timeRange: false,
})

/** 判断输入是否为合法的宫格拓扑标识。 */
export function isMultiChartTopology(value: unknown): value is MultiChartTopology {
  return MULTI_CHART_TOPOLOGIES.some((item) => item.id === value)
}

/** 由网格派生窗格总数：主图跨 rowSpan 行时少占一个槽位。 */
export function topologyPaneCount(grid: TopologyGrid): number {
  return grid.columns * grid.rows - (grid.primaryRowSpan - 1)
}

/**
 * 在当前可见 K 线窗口内查找与广播时间戳距离最近的可见槽位下标。
 *
 * @param timestamps 完整序列的时间戳数组
 * @param visibleStart 可见窗口起始逻辑索引
 * @param visibleCount 可见槽位数量（与 `kLineCenters.length` 对应）
 * @param targetTimestamp 源窗格广播的毫秒时间戳
 * @returns 可见槽位相对下标 `[0, visibleCount - 1]`；无有效数据时返回 `-1`
 */
export function findNearestVisibleTimestampIndex(
  timestamps: readonly number[],
  visibleStart: number,
  visibleCount: number,
  targetTimestamp: number,
): number {
  if (visibleCount <= 0 || timestamps.length === 0 || !Number.isFinite(targetTimestamp)) {
    return -1
  }
  let bestVisibleIdx = -1
  let bestDiff = Number.POSITIVE_INFINITY
  for (let i = 0; i < visibleCount; i++) {
    const ts = timestamps[visibleStart + i]
    if (ts === undefined) continue
    const diff = Math.abs(ts - targetTimestamp)
    if (diff < bestDiff) {
      bestDiff = diff
      bestVisibleIdx = i
    }
  }
  return bestVisibleIdx
}

/**
 * 把广播时间戳映射为目标窗格当前可见的绝对逻辑索引。
 *
 * 直接用帧几何的数据对象遍历，避免每次 hover 都为整段序列生成时间戳数组。
 *
 * @param geometry 目标窗格已提交的帧几何；未就绪时为 `null`
 * @param timestamp 源窗格广播的毫秒时间戳；`null` 表示清空
 * @returns 可交给 `lockCrosshairAt` 的绝对索引；无法映射时为 `null`
 */
export function findNearestVisibleFrameIndex(
  geometry: VisibleFrameGeometry | null,
  timestamp: number | null,
): number | null {
  if (!geometry || timestamp === null || !Number.isFinite(timestamp)) return null
  const count = geometry.kLineCenters.length
  const { start } = geometry.range
  if (count <= 0) return null
  let bestIdx = -1
  let bestDiff = Number.POSITIVE_INFINITY
  for (let i = 0; i < count; i++) {
    const ts = geometry.data[start + i]?.timestamp
    if (ts === undefined) continue
    const diff = Math.abs(ts - timestamp)
    if (diff < bestDiff) {
      bestDiff = diff
      bestIdx = i
    }
  }
  return bestIdx < 0 ? null : start + bestIdx
}

/**
 * 创建框架无关的多图分屏状态协调器。
 *
 * @param persistence 可选外部持久化适配器
 */
export function createMultiChartGridController(
  persistence?: MultiChartGridPersistence,
): MultiChartGridController {
  const loaded = persistence?.load() ?? null
  const initialTopology: MultiChartTopology =
    loaded && isMultiChartTopology(loaded.topology) ? loaded.topology : '1x1'
  const rawSync = loaded?.sync
  const initialSync: ChartSyncFlags = {
    symbol: typeof rawSync?.symbol === 'boolean' ? rawSync.symbol : DEFAULT_CHART_SYNC_FLAGS.symbol,
    interval:
      typeof rawSync?.interval === 'boolean' ? rawSync.interval : DEFAULT_CHART_SYNC_FLAGS.interval,
    crosshair:
      typeof rawSync?.crosshair === 'boolean'
        ? rawSync.crosshair
        : DEFAULT_CHART_SYNC_FLAGS.crosshair,
    timeRange:
      typeof rawSync?.timeRange === 'boolean'
        ? rawSync.timeRange
        : DEFAULT_CHART_SYNC_FLAGS.timeRange,
  }

  const topology = createSignal<MultiChartTopology>(initialTopology)
  const sync = createSignal<ChartSyncFlags>(initialSync)
  const activeCellId = createSignal<string>('cell-0')
  const maximizedCellId = createSignal<string | null>(null)
  const crosshairBroadcast = createSignal<CrosshairTimestampBroadcast | null>(null)

  /** 拓扑的网格描述只从常量表读取一次，不在控制器里另存一份。 */
  function topologyGrid(id: MultiChartTopology): TopologyGrid {
    return (
      MULTI_CHART_TOPOLOGIES.find((item) => item.id === id)?.grid ?? {
        columns: 1,
        rows: 1,
        primaryRowSpan: 1,
      }
    )
  }

  const paneCount = computed(() => topologyPaneCount(topologyGrid(topology())))
  const secondaryCellIds = computed<ReadonlyArray<string>>(() => {
    const count = paneCount()
    if (count <= 1) return []
    return Array.from({ length: count - 1 }, (_, idx) => `cell-${idx + 1}`)
  })

  function persistSnapshot(): void {
    persistence?.save({
      topology: topology.peek(),
      sync: sync.peek(),
    })
  }

  function setTopology(next: MultiChartTopology): void {
    if (!isMultiChartTopology(next)) return
    batch(() => {
      topology.set(next)
      maximizedCellId.set(null)
      const maxIdx = topologyPaneCount(topologyGrid(next)) - 1
      const curMatch = /^cell-(\d+)$/.exec(activeCellId.peek())
      if (curMatch && Number(curMatch[1]) > maxIdx) {
        activeCellId.set('cell-0')
      }
    })
    persistSnapshot()
  }

  function toggleSync(key: keyof ChartSyncFlags): void {
    const prev = sync.peek()
    const nextFlags: ChartSyncFlags = {
      ...prev,
      [key]: !prev[key],
    }
    batch(() => {
      sync.set(nextFlags)
      if (key === 'crosshair' && !nextFlags.crosshair) {
        crosshairBroadcast.set(null)
      }
    })
    persistSnapshot()
  }

  /** 焦点格必须是已存在的 `cell-N`；越界 id 直接忽略，避免把路由指向不存在的窗格。 */
  function focusCell(cellId: string): void {
    if (!/^cell-\d+$/.test(cellId)) return
    const index = Number(cellId.slice('cell-'.length))
    if (index < 0 || index >= paneCount.peek()) return
    activeCellId.set(cellId)
  }

  /** 最大化只允许当前拓扑内的窗格；未知 id 忽略。 */
  function toggleMaximize(cellId?: string): void {
    if (paneCount.peek() <= 1) return
    const target = cellId ?? activeCellId.peek()
    if (!/^cell-\d+$/.test(target)) return
    const index = Number(target.slice('cell-'.length))
    if (index < 0 || index >= paneCount.peek()) return
    maximizedCellId.set(maximizedCellId.peek() === target ? null : target)
  }

  function broadcastCrosshair(sourceCellId: string, timestamp: number | null): void {
    if (!sync.peek().crosshair) {
      if (crosshairBroadcast.peek() !== null) crosshairBroadcast.set(null)
      return
    }
    if (timestamp === null) {
      if (crosshairBroadcast.peek()?.sourceCellId === sourceCellId) {
        crosshairBroadcast.set(null)
      }
      return
    }
    const cur = crosshairBroadcast.peek()
    if (cur && cur.sourceCellId === sourceCellId && cur.timestamp === timestamp) return
    crosshairBroadcast.set({ sourceCellId, timestamp })
  }

  return {
    topology: asReadonlySignal(topology),
    sync: asReadonlySignal(sync),
    activeCellId: asReadonlySignal(activeCellId),
    maximizedCellId: asReadonlySignal(maximizedCellId),
    paneCount,
    secondaryCellIds,
    crosshairBroadcast: asReadonlySignal(crosshairBroadcast),
    setTopology,
    toggleSync,
    focusCell,
    toggleMaximize,
    broadcastCrosshair,
  }
}
