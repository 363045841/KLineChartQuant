/**
 * 计算行情泵：把数据层的高频更新按窗口合并，再交给计算中枢。
 *
 * 指标要按 tick 更新最后一根，但逐次推送会让计算永远追不上行情：结果每次算完就已过期。
 * 因此按调度窗口合并，一个窗口只推一条最新快照与一个修订号。
 */
import { seriesSelectionKey } from '@/data/buffer/seriesSelection.js'
import { DATA_CHANGE_KINDS, type DataChangeKind } from '@/data/buffer/types.js'
import type { BarsSelection } from '@/data/buffer/seriesSelection.js'
import type { InstrumentDescriptor } from '@/data/provider/types.js'
import type { KLineData } from '@/foundation/types/price.js'

/** 一次待合并的行情更新；修订号由泵在冲刷时分配。 */
export interface CalculationFeedUpdate {
  readonly selection: BarsSelection
  readonly instrument: InstrumentDescriptor
  readonly data: readonly KLineData[]
  readonly kind: DataChangeKind
  readonly start: number
  readonly live: boolean
  readonly closedBarTime?: number
}

/** 一次冲刷产出的行情帧；同一窗口的多次更新已合并成一条。 */
export interface CalculationFeedFrame extends CalculationFeedUpdate {
  readonly revision: number
}

export interface CalculationFeedPump {
  /** 记录一次更新；同一序列在同一窗口内的多次更新合并。 */
  push(update: CalculationFeedUpdate): void
  /** 序列被移除后丢弃它的待推送帧。 */
  forget(feedKey: string): void
  /** 停止合并窗口；已在队列里的帧不再推送。 */
  dispose(): void
}

/** 变化种类的覆盖强度：合并后取最强的一种，起点取最早的一个。 */
const KIND_PRIORITY: Readonly<Record<DataChangeKind, number>> = {
  [DATA_CHANGE_KINDS.tail]: 1,
  [DATA_CHANGE_KINDS.correct]: 1,
  [DATA_CHANGE_KINDS.append]: 2,
  [DATA_CHANGE_KINDS.prepend]: 3,
  [DATA_CHANGE_KINDS.extend]: 3,
  [DATA_CHANGE_KINDS.replace]: 4,
}

/** 合并两次更新：数据取最新一份，覆盖范围取并集。 */
function mergeUpdates(
  previous: CalculationFeedUpdate,
  next: CalculationFeedUpdate,
): CalculationFeedUpdate {
  const kind =
    KIND_PRIORITY[next.kind] >= KIND_PRIORITY[previous.kind] ? next.kind : previous.kind
  const closedBarTime = next.closedBarTime ?? previous.closedBarTime
  return {
    ...next,
    kind,
    start: Math.min(previous.start, next.start),
    ...(closedBarTime === undefined ? {} : { closedBarTime }),
  }
}

/**
 * 创建计算行情泵。
 *
 * @param options - 冲刷回调与合并窗口调度；调度注入让单测不必等真实定时器
 * @returns 行情泵
 */
export function createCalculationFeedPump(options: {
  readonly publish: (frame: CalculationFeedFrame) => void
  readonly schedule: (run: () => void) => () => void
  /** 该序列是否可以直接推送；忙时先把帧攒着，等计算完成再推（背压）。 */
  readonly ready?: (feedKey: string) => boolean
}): CalculationFeedPump {
  const pending = new Map<string, CalculationFeedUpdate>()
  /** 已推送过至少一帧的序列；首帧立即推送，读方不用等合并窗口。 */
  const known = new Set<string>()
  let cancelScheduled: (() => void) | null = null
  let revision = 0
  let disposed = false

  /** 冲刷一个窗口：每个序列只推一条最新帧，各自分配新修订号。 */
  function flush(): void {
    cancelScheduled = null
    if (disposed) return
    let deferred = false
    for (const [key, update] of pending) {
      // 上一版还没算完就继续攒：重指标不会因为行情快而被反复全量重算。
      if (options.ready !== undefined && !options.ready(key)) {
        deferred = true
        continue
      }
      pending.delete(key)
      revision += 1
      options.publish({ ...update, revision })
    }
    if (deferred) cancelScheduled = options.schedule(flush)
  }

  return {
    push(update) {
      if (disposed) return
      const key = seriesSelectionKey(update.selection)
      // 首帧没有可合并的对象，直接推送：读方（Agent、警报）不必等一个窗口。
      const ready = options.ready === undefined || options.ready(key)
      if (!known.has(key) && ready) {
        known.add(key)
        revision += 1
        options.publish({ ...update, revision })
        return
      }
      known.add(key)
      const previous = pending.get(key)
      pending.set(key, previous === undefined ? update : mergeUpdates(previous, update))
      cancelScheduled ??= options.schedule(flush)
    },
    forget(feedKey) {
      known.delete(feedKey)
      pending.delete(feedKey)
    },
    dispose() {
      if (disposed) return
      disposed = true
      known.clear()
      pending.clear()
      cancelScheduled?.()
      cancelScheduled = null
    },
  }
}
