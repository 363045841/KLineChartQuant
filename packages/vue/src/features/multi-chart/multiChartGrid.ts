/**
 * Vue 同屏多图分屏上下文桥接：把 Core 的 `MultiChartGridController` 信号桥接为只读 Vue Ref，
 * 并通过统一的 LocalStorage 持久化原语保存拓扑与联动开关。
 */
import {
  type ChartSyncFlags,
  type CrosshairTimestampBroadcast,
  createLocalStoragePersistence,
  createMultiChartGridController,
  DEFAULT_CHART_SYNC_FLAGS,
  isMultiChartTopology,
  type KeyValueStorage,
  MULTI_CHART_TOPOLOGIES,
  type MultiChartGridSnapshot,
  type MultiChartTopology,
  type PersistenceCodec,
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

/** 持久化键的前缀；具体工作区由 `workspaceScope` 隔离。 */
const STORAGE_PREFIX = '@363045841yyt/klinechart/multi-grid/v1'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

/** 持久化边界：只接受已知拓扑与布尔开关，未知字段不进入内存状态。 */
const SNAPSHOT_CODEC: PersistenceCodec<MultiChartGridSnapshot> = {
  encode: (snapshot) => snapshot,
  decode: (raw) => {
    if (!isRecord(raw) || !isMultiChartTopology(raw.topology)) {
      throw new Error('Invalid multi-chart grid snapshot')
    }
    const sync = isRecord(raw.sync) ? raw.sync : {}
    const flag = (key: keyof ChartSyncFlags): boolean =>
      typeof sync[key] === 'boolean' ? sync[key] : DEFAULT_CHART_SYNC_FLAGS[key]
    return {
      topology: raw.topology,
      sync: {
        symbol: flag('symbol'),
        interval: flag('interval'),
        crosshair: flag('crosshair'),
        timeRange: flag('timeRange'),
      },
    }
  },
}

/**
 * 顶栏操作的路由目标：品种联动开启时永远主图；关闭时只允许已注册的焦点副窗格。
 *
 * @param syncSymbol 品种联动是否开启
 * @param activeCellId 当前焦点窗格
 * @param availableCellIds 已挂载副窗格集合
 * @returns `cell-0`、焦点副窗格 id；副窗格尚未就绪时返回 `null`（显式 no-op）
 */
export function resolveActiveTargetCell(
  syncSymbol: boolean,
  activeCellId: string,
  availableCellIds: ReadonlySet<string>,
): string | null {
  if (syncSymbol || activeCellId === 'cell-0') return 'cell-0'
  return availableCellIds.has(activeCellId) ? activeCellId : null
}

/**
 * 创建带工作区隔离的多图分屏上下文。
 *
 * @param workspaceScope 工作区作用域（多标签各自隔离）；省略时共享默认作用域
 * @param storage 可选存储后端；测试或桌面宿主可注入内存实现
 */
export function createMultiChartGridState(
  workspaceScope = 'default',
  storage?: KeyValueStorage | null,
): MultiChartGridContext {
  const persistence = createLocalStoragePersistence<MultiChartGridSnapshot>({
    key: `${STORAGE_PREFIX}:${workspaceScope}`,
    codec: SNAPSHOT_CODEC,
    ...(storage === undefined ? {} : { storage }),
  })
  const core = createMultiChartGridController({
    load: () => {
      try {
        return persistence.load()
      } catch {
        return null
      }
    },
    save: (snapshot) => {
      try {
        persistence.save(snapshot)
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
