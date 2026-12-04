/** 主图数据 buffer 业务状态：activeBuffer、数据版本与 symbol 目录。 */

import type { SymbolSpec } from '@/data/symbolSpec.js'
import type { SymbolInfo } from '../../controllers/types.js'
import {
  type BarsSelection,
  SERIES_SELECTION_KIND,
  type TimeShareSelection,
} from '../../data/buffer/seriesSelection.js'
import type { InstrumentDescriptor, TimeShareRange } from '../../data/provider/types.js'
import { batch, createSubState } from '../../foundation/reactivity/signal.js'
import type { KLineData, TimeShareData } from '../../foundation/types/price.js'

/** 活动 Buffer 快照判别字段字面量；空态与两类序列共用同一取值来源。 */
export const ACTIVE_BUFFER_KIND = {
  empty: 'empty',
  bars: SERIES_SELECTION_KIND.bars,
  timeShare: SERIES_SELECTION_KIND.timeShare,
} as const

/** Kernel 中当前活动 Buffer 的原子业务快照；品种描述随数据一起发布。 */
export type ActiveBufferSnapshot =
  | {
      readonly kind: typeof ACTIVE_BUFFER_KIND.empty
      readonly dataRevision: number
      readonly selection: null
      readonly instrument: null
      readonly data: ReadonlyArray<never>
      readonly loading: false
      readonly error: null
      readonly timezone: null
      readonly timeShareRange: null
      readonly timeSharePreClose: null
    }
  | {
      readonly kind: typeof ACTIVE_BUFFER_KIND.bars
      readonly dataRevision: number
      readonly selection: BarsSelection
      readonly instrument: InstrumentDescriptor
      readonly data: ReadonlyArray<KLineData>
      readonly loading: boolean
      readonly error: string | null
      /** K 线服务端返回的时区。 */
      readonly timezone: string | null
      readonly timeShareRange: null
      readonly timeSharePreClose: null
    }
  | {
      readonly kind: typeof ACTIVE_BUFFER_KIND.timeShare
      readonly dataRevision: number
      readonly selection: TimeShareSelection
      readonly instrument: InstrumentDescriptor | null
      readonly data: ReadonlyArray<TimeShareData>
      readonly loading: boolean
      readonly error: string | null
      readonly timezone: string | null
      readonly timeShareRange: TimeShareRange | null
      readonly timeSharePreClose: number | null
    }

/** 创建空活动快照。 */
function emptyActiveBufferSnapshot(): ActiveBufferSnapshot {
  return Object.freeze({
    kind: ACTIVE_BUFFER_KIND.empty,
    dataRevision: 0,
    selection: null,
    instrument: null,
    data: Object.freeze([]),
    loading: false,
    error: null,
    timezone: null,
    timeShareRange: null,
    timeSharePreClose: null,
  })
}

/** 写入活动数据时由 State 分配 revision，调用方不能伪造。 */
type ActiveBufferSnapshotInput = ActiveBufferSnapshot extends infer Snapshot
  ? Snapshot extends unknown
    ? Omit<Snapshot, 'dataRevision'>
    : never
  : never

/** 在保留判别联合类型的前提下，为外部快照分配 data revision。 */
function snapshotWithRevision(
  snapshot: ActiveBufferSnapshotInput,
  dataRevision: number,
): ActiveBufferSnapshot {
  return Object.freeze({ ...snapshot, dataRevision }) as ActiveBufferSnapshot
}

function snapshotSymbols(symbols: ReadonlyArray<SymbolSpec>): ReadonlyArray<SymbolSpec> {
  return Object.freeze(symbols.map((symbol) => Object.freeze({ ...symbol })))
}

export function createDataState() {
  const { signals, readonly } = createSubState(
    {
      activeBuffer: emptyActiveBufferSnapshot(),
      symbols: [] as ReadonlyArray<SymbolSpec>,
      symbolCatalog: [] as ReadonlyArray<SymbolInfo>,
    },
    {
      data: (s) => s.activeBuffer().data,
      loading: (s) => s.activeBuffer().loading,
      error: (s) => s.activeBuffer().error,
      activeSelection: (s) => s.activeBuffer().selection,
      timeShareRange: (s) => s.activeBuffer().timeShareRange,
      timeSharePreClose: (s) => s.activeBuffer().timeSharePreClose,
      dataLength: (s) => s.activeBuffer().data.length,
      dataRevision: (s) => s.activeBuffer().dataRevision,
    },
  )

  return {
    readonly,

    actions: {
      setSymbols(symbols: ReadonlyArray<SymbolSpec>) {
        signals.symbols.set(snapshotSymbols(symbols))
      },

      setSymbolCatalog(catalog: ReadonlyArray<SymbolInfo>) {
        signals.symbolCatalog.set(catalog)
      },

      /**
       * 发布完整活动 Buffer 快照，避免缓冲切换中间态。
       *
       * 品种描述与数据同批发布，足迹、脚本等消费者只读这一份快照，不再单独缓存就绪行情。
       *
       * @param snapshot - 活动 Buffer 的完整快照（不含 revision）
       */
      applyActiveBufferSnapshot(snapshot: ActiveBufferSnapshotInput) {
        const previous = readonly.activeBuffer.peek()
        const dataChanged =
          previous.selection !== snapshot.selection || previous.data !== snapshot.data
        const dataRevision = dataChanged ? previous.dataRevision + 1 : previous.dataRevision
        batch(() => signals.activeBuffer.set(snapshotWithRevision(snapshot, dataRevision)))
      },

      reset() {
        batch(() => {
          signals.activeBuffer.set(emptyActiveBufferSnapshot())
          signals.symbols.set([])
          signals.symbolCatalog.set([])
        })
      },
    },

    dispose() {
      this.actions.reset()
    },
  }
}

export type DataStateModule = ReturnType<typeof createDataState>
