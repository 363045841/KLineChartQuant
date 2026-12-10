/**
 * Vue 同屏多图分屏上下文桥接：将 Core 的 `MultiChartGridController` 信号桥接为只读 Vue Ref，
 * 并绑定基于工作区 `storageScope` 隔离的 `localStorage` 持久化适配器。
 */
import {
  type ChartSyncFlags,
  type CrosshairTimestampBroadcast,
  createMultiChartGridController,
  MULTI_CHART_TOPOLOGIES,
  type MultiChartGridSnapshot,
  type MultiChartTopology,
  SECONDARY_DEFAULT_PERIODS,
  type TopologyOption,
} from '@363045841yyt/klinechart-core'
import { coreSignalToVueRef } from '@vue-src/utils/signalBridge.js'
import type { ComputedRef, InjectionKey } from 'vue'

export {
  type ChartSyncFlags,
  type CrosshairTimestampBroadcast,
  MULTI_CHART_TOPOLOGIES,
  type MultiChartTopology,
  SECONDARY_DEFAULT_PERIODS,
  type TopologyOption,
}

/** Vue 侧消费的多图分屏注入上下文。 */
export interface MultiChartGridContext {
  readonly topology: ComputedRef<MultiChartTopology>
  readonly sync: ComputedRef<ChartSyncFlags>
  readonly activeCellId: ComputedRef<string>
  readonly maximizedCellId: ComputedRef<string | null>
  readonly paneCount: ComputedRef<number>
  readonly secondaryCellIds: ComputedRef<ReadonlyArray<string>>
  readonly crosshairBroadcast: ComputedRef<CrosshairTimestampBroadcast | null>
  setTopology(next: MultiChartTopology): void
  toggleSync(key: keyof ChartSyncFlags): void
  focusCell(cellId: string): void
  toggleMaximize(cellId?: string): void
  broadcastCrosshair(sourceCellId: string, timestamp: number | null): void
}

/** 工作台内注入同屏多图分屏状态的唯一键。 */
export const MULTI_CHART_GRID_KEY: InjectionKey<MultiChartGridContext> = Symbol(
  'klinechart-multi-chart-grid',
)

const STORAGE_PREFIX = '@363045841yyt/klinechart/multi-grid/v1:'

/**
 * 创建带本地存储隔离的 Vue 同屏多图分屏上下文。
 *
 * @param storageScope 布局归档作用域（多标签各自隔离）
 */
export function createMultiChartGridState(storageScope = 'default'): MultiChartGridContext {
  const storageKey = `${STORAGE_PREFIX}${storageScope}`
  const core = createMultiChartGridController({
    load: (): Partial<MultiChartGridSnapshot> | null => {
      if (typeof window === 'undefined') return null
      try {
        const raw = window.localStorage.getItem(storageKey)
        if (!raw) return null
        return JSON.parse(raw) as Partial<MultiChartGridSnapshot>
      } catch {
        return null
      }
    },
    save: (snapshot) => {
      if (typeof window === 'undefined') return
      try {
        window.localStorage.setItem(storageKey, JSON.stringify(snapshot))
      } catch {
        // 受限浏览器存储环境下静默降级为会话内存态
      }
    },
  })

  return {
    topology: coreSignalToVueRef(core.topology),
    sync: coreSignalToVueRef(core.sync),
    activeCellId: coreSignalToVueRef(core.activeCellId),
    maximizedCellId: coreSignalToVueRef(core.maximizedCellId),
    paneCount: coreSignalToVueRef(core.paneCount),
    secondaryCellIds: coreSignalToVueRef(core.secondaryCellIds),
    crosshairBroadcast: coreSignalToVueRef(core.crosshairBroadcast),
    setTopology: (next) => core.setTopology(next),
    toggleSync: (key) => core.toggleSync(key),
    focusCell: (cellId) => core.focusCell(cellId),
    toggleMaximize: (cellId) => core.toggleMaximize(cellId),
    broadcastCrosshair: (sourceCellId, timestamp) =>
      core.broadcastCrosshair(sourceCellId, timestamp),
  }
}
