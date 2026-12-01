/**
 * 共享运行时工厂：组合行情、定义、计算与取数服务，不创建任何消费者。
 */

import { seriesSelectionKey } from '@/data/buffer/seriesSelection.js'
import { DATA_CHANGE_KINDS, type DataChangeKind } from '@/data/buffer/types.js'
import type { ComputeChange } from '@363045841yyt/klinechart-plot-contracts'
import { createMarketDataService } from '@/data/service/index.js'
import { applyMarketSessions } from '@/foundation/config/marketSession/applyMarketSessions.js'
import { MarketSessionRegistry } from '@/foundation/config/marketSession/marketSessionRegistry.js'
import { createCalculationHub } from '../../calculation/index.js'
import { createCalculationFeedPump } from './calculationFeedPump.js'
import { createCalculationMarket } from '../../calculation/market/index.js'
import { toCalculationDefinition } from '../../indicators/instances/assembly/toCalculationDefinition.js'
import type { MarketRuntime, MarketRuntimeOptions } from '../types.js'

const CHANGE_KINDS: Readonly<Record<DataChangeKind, ComputeChange['kind']>> = {
  [DATA_CHANGE_KINDS.append]: 'append',
  [DATA_CHANGE_KINDS.tail]: 'update',
  [DATA_CHANGE_KINDS.correct]: 'update',
  [DATA_CHANGE_KINDS.prepend]: 'replace',
  [DATA_CHANGE_KINDS.extend]: 'replace',
  [DATA_CHANGE_KINDS.replace]: 'reset',
}

/** 把数据层的变化翻译成计算层的变化；start 是首个受影响下标。 */
function toComputeChange(
  dataKind: DataChangeKind,
  start: number,
  revision: number,
): ComputeChange {
  const kind = CHANGE_KINDS[dataKind]
  return {
    kind,
    start: kind === 'append' || kind === 'update' ? start : 0,
    revision,
  }
}

/**
 * 合并窗口长度：一个刷新周期内的高频更新只推一帧。
 *
 * 窗口按最重的指标（成交量分布、期权关键位这类全窗统计）定：它们单轮要几百毫秒，
 * 16 毫秒推一帧会让脚本线程持续满载。500 毫秒既保留盘中可见，又不会把机器打满。
 */
const CALCULATION_FLUSH_MS = 500

/** 单轮计算超过这个耗时就不做盘中刷新：留给收线，避免脚本线程常驻满载。 */
const LIVE_REFRESH_MAX_MS = 50

/** 安排一次合并窗口冲刷；返回取消函数。 */
function scheduleMergeWindow(run: () => void): () => void {
  const id = setTimeout(run, CALCULATION_FLUSH_MS)
  return () => clearTimeout(id)
}

/** 创建共享运行时；所有资源由本对象持有并释放。 */
export function createMarketRuntime(options: MarketRuntimeOptions): MarketRuntime {
  const marketSessions = new MarketSessionRegistry()
  const applySessions = (): void =>
    applyMarketSessions(
      marketSessions,
      options.market.registry.getAll().map((provider) => provider.source),
      options.marketSessions,
    )
  applySessions()
  const unsubscribeSessions = options.market.registry.state.subscribe(applySessions)

  const data = createMarketDataService({
    registry: options.market.registry,
    stream: options.market.stream,
    marketSessions,
    clock: options.clock,
    health: options.market.health,
  })
  const calculation = createCalculationHub({
    resolveDefinition: (definitionId) => {
      const metadata = options.definitions.getDefinition(definitionId)
      return metadata === undefined ? undefined : toCalculationDefinition(metadata)
    },
    marketData: createCalculationMarket(data, marketSessions),
  })

  // 实时行情先并入合并窗口再推给计算中枢：指标跟着最新价走，但不会逐帧重算。
  const feedPump = createCalculationFeedPump({
    publish: (frame) => {
      calculation.updateFeed({
        identity: frame.selection,
        dataRevision: frame.revision,
        timestamps: frame.data.map((bar) => bar.timestamp),
        data: frame.data,
        change: toComputeChange(frame.kind, frame.start, frame.revision),
        live: frame.live,
        ...(frame.closedBarTime === undefined ? {} : { closedBarTime: frame.closedBarTime }),
        market: { selection: frame.selection, instrument: frame.instrument },
      })
    },
    schedule: scheduleMergeWindow,
    // 背压：上一版指标还没算完就先攒着行情，避免重指标被逐帧全量重算。
    ready: (feedKey) => !calculation.busy(feedKey),
  })

  /** 每条序列最近一次见到的末根时间戳，用来识别是否跨到新 K 线。 */
  const lastBarTime = new Map<string, number>()

  const unsubscribeBars = data.subscribeBars((selection, update) => {
    const feedKey = seriesSelectionKey(selection)
    if (!update) {
      feedPump.forget(feedKey)
      calculation.removeFeed(feedKey)
      return
    }
    const { change, instrument, liveBarTime, closedBarTime } = update
    if (!change.data.length) return
    // 盘中逐帧刷新只对算得快的指标成立：最近一轮超过阈值就只吃收线帧，
    // 否则成交量分布这类全窗统计会一直占满脚本线程（实测单轮数百毫秒）。
    // 收线帧必须永远放行，否则警报和指标会停在旧的一根 K 线上。
    // 桌面端实时行情不带收线标记，一律按「末根时间戳是否变化」判断有没有跨到新 K 线。
    const barTime = change.data.at(-1)?.timestamp
    const previousBarTime = lastBarTime.get(feedKey)
    if (barTime !== undefined) lastBarTime.set(feedKey, barTime)
    const newBar = previousBarTime !== undefined && barTime !== previousBarTime
    const forming = !newBar && liveBarTime !== undefined && closedBarTime === undefined
    if (forming && (calculation.cost(feedKey) ?? 0) > LIVE_REFRESH_MAX_MS) {
      return
    }
    feedPump.push({
      selection,
      instrument,
      data: change.data,
      kind: change.kind,
      start: change.start,
      live: liveBarTime !== undefined && liveBarTime === change.data.at(-1)?.timestamp,
      ...(closedBarTime === undefined ? {} : { closedBarTime }),
    })
  })

  const unsubscribeDefinitions = options.definitions.commits.subscribe(() => {
    const commit = options.definitions.commits.peek()
    if (!commit) return
    const changed = [...commit.updated, ...commit.removed].map((definition) => definition.name)
    if (changed.length > 0) calculation.invalidateDefinitions(changed)
  })

  let disposed = false
  return {
    market: options.market,
    definitions: options.definitions,
    calculation,
    marketSessions,
    data,
    clock: options.clock,
    dispose() {
      if (disposed) return
      disposed = true
      unsubscribeDefinitions()
      unsubscribeSessions()
      unsubscribeBars()
      feedPump.dispose()
      data.dispose()
      calculation.dispose()
    },
  }
}
