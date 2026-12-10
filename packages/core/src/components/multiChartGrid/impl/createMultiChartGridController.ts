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
  TopologyOption,
} from '../types.js'

/** 标准分屏宫格模板清单。 */
export const MULTI_CHART_TOPOLOGIES: ReadonlyArray<TopologyOption> = Object.freeze([
  { id: '1x1', label: '单图布局 (1)', shortLabel: '1', paneCount: 1 },
  { id: '1x2', label: '双图并列 (1×2)', shortLabel: '1×2', paneCount: 2 },
  { id: '2x1', label: '双图上下 (2×1)', shortLabel: '2×1', paneCount: 2 },
  { id: '1+2', label: '主副三图 (1+2)', shortLabel: '1+2', paneCount: 3 },
  { id: '2x2', label: '四宫格 (2×2)', shortLabel: '2×2', paneCount: 4 },
  { id: '2x3', label: '六宫格 (2×3)', shortLabel: '2×3', paneCount: 6 },
  { id: '2x4', label: '八宫格 (2×4)', shortLabel: '2×4', paneCount: 8 },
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

  const paneCount = computed(
    () => MULTI_CHART_TOPOLOGIES.find((item) => item.id === topology())?.paneCount ?? 1,
  )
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
      const maxIdx = (MULTI_CHART_TOPOLOGIES.find((item) => item.id === next)?.paneCount ?? 1) - 1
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

  function focusCell(cellId: string): void {
    if (!cellId.trim()) return
    activeCellId.set(cellId)
  }

  function toggleMaximize(cellId?: string): void {
    if (paneCount.peek() <= 1) return
    const target = cellId ?? activeCellId.peek()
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
