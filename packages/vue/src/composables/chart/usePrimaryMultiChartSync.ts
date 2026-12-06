/**
 * 主图与同屏多图分屏网格的联动桥接 composable：
 * - 管理副窗格控制器注册表，关闭品种/周期联动时把顶栏操作路由到当前激活副窗格；
 * - 维护主图 `cell-0` 的时间戳十字线广播与反向像素投影，以及可视时间轴范围派生。
 */
import { findNearestVisibleTimestampIndex } from '@363045841yyt/klinechart-core'
import { type ChartController, MAIN_PANE_ID } from '@363045841yyt/klinechart-core/controllers'
import { KLinePeriod } from '@363045841yyt/klinechart-core/market-data'
import { useControllerSignal } from '@vue-src/composables/chart/useControllerSignal.js'
import {
  type MultiChartGridContext,
  SECONDARY_DEFAULT_PERIODS,
} from '@vue-src/features/multi-chart/multiChartGrid.js'
import { computed, type Ref, ref, watch } from 'vue'

/**
 * 绑定主图控制器与多图分屏协调器。
 */
export function usePrimaryMultiChartSync(
  primaryController: Readonly<Ref<ChartController | null>>,
  multiGrid: MultiChartGridContext,
  applyPrimaryPeriod: (level: string) => void,
) {
  const secondaryControllers = new Map<string, ChartController>()
  const primaryViewport = useControllerSignal(
    primaryController,
    (ctrl) => ctrl.viewport,
    () => null,
  )

  const primaryVisibleRange = computed<{ from: number; to: number } | null>(() => {
    const vp = primaryViewport.value
    if (!vp || vp.visibleTo <= vp.visibleFrom) return null
    return { from: vp.visibleFrom, to: vp.visibleTo }
  })

  const primarySyncedCrosshairX = ref<number | null>(null)
  let primaryFrameCenters: {
    centers: readonly number[]
    start: number
    timestamps: readonly number[]
  } | null = null

  function recomputePrimarySyncedCrosshair(): void {
    const broadcast = multiGrid.crosshairBroadcast.value
    if (
      !multiGrid.sync.value.crosshair ||
      !broadcast ||
      broadcast.sourceCellId === 'cell-0' ||
      !primaryFrameCenters ||
      primaryFrameCenters.centers.length === 0
    ) {
      primarySyncedCrosshairX.value = null
      return
    }
    const { centers, start, timestamps } = primaryFrameCenters
    const bestIdx = findNearestVisibleTimestampIndex(
      timestamps,
      start,
      centers.length,
      broadcast.timestamp,
    )
    const center = bestIdx >= 0 ? centers[bestIdx] : undefined
    primarySyncedCrosshairX.value = center !== undefined ? Math.round(center) : null
  }

  watch(
    primaryController,
    (ctrl, _, onCleanup) => {
      if (!ctrl) return
      const syncLayerId = 'primary-grid-sync-probe'
      ctrl.useRenderer({
        id: syncLayerId,
        role: 'overlay',
        pane: MAIN_PANE_ID,
        z: 0,
        visible: true,
        paint: (ctx) => {
          primaryFrameCenters = {
            centers: ctx.kLineCenters.slice(),
            start: ctx.range.start,
            timestamps: ctx.data.map((bar) => bar.timestamp),
          }
          recomputePrimarySyncedCrosshair()
        },
        dispose: () => {
          primaryFrameCenters = null
        },
      })
      const unsubInteraction = ctrl.interactionState.subscribe(() => {
        if (multiGrid.paneCount.value <= 1) return
        const idx = ctrl.interactionState.peek().hoveredIndex
        if (idx === null || idx < 0) {
          multiGrid.broadcastCrosshair('cell-0', null)
          return
        }
        const bar = ctrl.getData()[idx]
        multiGrid.broadcastCrosshair('cell-0', bar ? bar.timestamp : null)
      })
      onCleanup(() => {
        unsubInteraction()
        ctrl.removeRenderer(syncLayerId)
      })
    },
    { immediate: true },
  )

  watch(
    () => multiGrid.crosshairBroadcast.value,
    () => recomputePrimarySyncedCrosshair(),
  )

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
    const activeId = multiGrid.activeCellId.value
    if (!multiGrid.sync.value.symbol && activeId !== 'cell-0') {
      return secondaryControllers.get(activeId) ?? primaryController.value
    }
    return primaryController.value
  }

  return {
    primaryVisibleRange,
    primarySyncedCrosshairX,
    secondaryDefaultPeriod,
    onSecondaryControllerReady,
    onSecondaryPeriodChange,
    onSecondaryCrosshairMove,
    resolveSymbolTargetController,
  }
}
