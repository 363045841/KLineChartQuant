/**
 * 主图与同屏多图分屏网格的联动桥接 composable：
 * - 管理副窗格控制器注册表，关闭品种联动时把顶栏操作路由到当前激活副窗格；
 * - 订阅主图已提交的帧几何，把广播时间戳映射为逻辑索引后用引擎十字线锁定；
 * - 由帧几何派生主图可见时间区间，供副窗格做时间轴联动。
 */
import { findNearestVisibleFrameIndex } from '@363045841yyt/klinechart-core'
import type { ChartController } from '@363045841yyt/klinechart-core/controllers'
import { KLinePeriod } from '@363045841yyt/klinechart-core/market-data'
import { useControllerSignal } from '@vue-src/composables/chart/useControllerSignal.js'
import {
  type MultiChartGridContext,
  resolveActiveTargetCell,
  SECONDARY_DEFAULT_PERIODS,
} from '@vue-src/features/multi-chart/multiChartGrid.js'
import { computed, type Ref, watch } from 'vue'

/**
 * 绑定主图控制器与多图分屏协调器。
 *
 * @param primaryController 主图控制器
 * @param multiGrid 分屏状态上下文
 * @param applyPrimaryPeriod 把一个周期只写到主图；副窗格周期联动统一走这里
 */
export function usePrimaryMultiChartSync(
  primaryController: Readonly<Ref<ChartController | null>>,
  multiGrid: MultiChartGridContext,
  applyPrimaryPeriod: (level: string) => void,
) {
  const secondaryControllers = new Map<string, ChartController>()
  const primaryFrameGeometry = useControllerSignal(
    primaryController,
    (ctrl) => ctrl.frameGeometry,
    () => null,
  )

  /** 主图可见区间以时间戳表达；`frameTimeRange` 的入参单位是毫秒时间。 */
  const primaryVisibleRange = computed<{ from: number; to: number } | null>(() => {
    const geometry = primaryFrameGeometry.value
    const count = geometry?.kLineCenters.length ?? 0
    if (!geometry || count <= 0) return null
    const from = geometry.data[geometry.range.start]?.timestamp
    const to = geometry.data[geometry.range.start + count - 1]?.timestamp
    return from !== undefined && to !== undefined && to >= from ? { from, to } : null
  })

  /** 当前锁定的竖线是否由同步产生；只回收自己写入的锁，不动用户手动锁定。 */
  let syncedLockActive = false
  /** 已写入的逻辑索引与时间戳；帧几何重复提交时避免重复触发重绘。 */
  let syncedIndex: number | null = null
  let syncedTimestamp: number | null = null

  function releaseSyncedCrosshair(): void {
    if (!syncedLockActive) return
    syncedLockActive = false
    syncedIndex = null
    syncedTimestamp = null
    primaryController.value?.unlockCrosshair()
  }

  /** 源窗格在主图之外时，把时间戳映射回主图并用引擎锁定竖线。 */
  function syncPrimaryCrosshair(): void {
    const controller = primaryController.value
    if (!controller) return
    const broadcast = multiGrid.crosshairBroadcast.value
    if (!multiGrid.sync.value.crosshair || !broadcast || broadcast.sourceCellId === 'cell-0') {
      releaseSyncedCrosshair()
      return
    }
    const index = findNearestVisibleFrameIndex(primaryFrameGeometry.value, broadcast.timestamp)
    if (index === null) {
      releaseSyncedCrosshair()
      return
    }
    if (syncedLockActive && syncedIndex === index && syncedTimestamp === broadcast.timestamp) return
    if (controller.lockCrosshairAt(index)) {
      syncedLockActive = true
      syncedIndex = index
      syncedTimestamp = broadcast.timestamp
    }
  }

  watch(
    [
      () => multiGrid.crosshairBroadcast.value,
      primaryFrameGeometry,
      () => multiGrid.sync.value.crosshair,
    ],
    syncPrimaryCrosshair,
    { immediate: true },
  )

  watch(primaryController, (controller, previous) => {
    if (previous && previous !== controller) releaseSyncedCrosshair()
  })

  function secondaryDefaultPeriod(cellIdx: number): KLinePeriod {
    return (
      SECONDARY_DEFAULT_PERIODS[cellIdx % SECONDARY_DEFAULT_PERIODS.length] ?? KLinePeriod.Min60
    )
  }

  function onSecondaryControllerReady(cellId: string, ctrl: ChartController | null): void {
    if (ctrl) secondaryControllers.set(cellId, ctrl)
    else secondaryControllers.delete(cellId)
  }

  function onSecondaryPeriodChange(period: KLinePeriod): void {
    if (multiGrid.sync.value.interval) {
      applyPrimaryPeriod(period)
    }
  }

  function onSecondaryCrosshairMove(cellId: string, timestamp: number | null): void {
    multiGrid.broadcastCrosshair(cellId, timestamp)
  }

  /** 当关闭品种联动且焦点落在副窗格时，返回该副窗格控制器以便单独切标的。 */
  function resolveSymbolTargetController(): ChartController | null {
    const cellId = resolveActiveTargetCell(
      multiGrid.sync.value.symbol,
      multiGrid.activeCellId.value,
      new Set(secondaryControllers.keys()),
    )
    if (cellId === null) return null
    if (cellId === 'cell-0') return primaryController.value
    return secondaryControllers.get(cellId) ?? null
  }

  return {
    primaryVisibleRange,
    secondaryDefaultPeriod,
    onSecondaryControllerReady,
    onSecondaryPeriodChange,
    onSecondaryCrosshairMove,
    resolveSymbolTargetController,
  }
}
