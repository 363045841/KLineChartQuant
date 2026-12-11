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
import { createCalculationDiagnostics } from './calculationDiagnostics.js'
import { createCalculationFeedPump } from './calculationFeedPump.js'
import { createCalculationMarket, NO_OPTION_FEED } from '../../calculation/market/index.js'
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

/** 发布节奏上限：再重的指标也至少每 5 秒刷一次，保证盘中可见。 */
const CADENCE_MAX_MS = 5000

/** 安排一次合并窗口冲刷；返回取消函数。 */
function scheduleMergeWindow(run: () => void): () => void {
  const id = setTimeout(run, CALCULATION_FLUSH_MS)
  return () => clearTimeout(id)
}

/** 创建共享运行时；所有资源由本对象持有并释放。 */
export function createMarketRuntime(options: MarketRuntimeOptions): MarketRuntime {
  // 端口归一化只在这一处：未注入期权数据端时用空端口，之后所有读取路径直接用结果。
  const optionFeed = options.optionFeed ?? NO_OPTION_FEED
  const marketSessions = new MarketSessionRegistry()
  const applySessions = (): void => {
    const health = options.market.health.state.peek()
    applyMarketSessions(
      marketSessions,
      options.market.registry.getAll().map((provider) => ({
        ...provider.source,
        marketModels: health[provider.source.id]?.marketModels ?? provider.source.marketModels,
      })),
      options.marketSessions,
    )
  }
  applySessions()
  const unsubscribeSessions = options.market.registry.state.subscribe(applySessions)
  const unsubscribeHealth = options.market.health.state.subscribe(applySessions)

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
    marketData: createCalculationMarket(data, marketSessions, optionFeed),
  })

  // 常驻诊断：每 30 秒按序列打一行，能看到推送、拦截、发布与最近耗时。
  const diagnostics = createCalculationDiagnostics(
    (feedKey) =>
      `cost=${calculation.cost(feedKey) ?? '-'}ms revision=${calculation.readDataRevision(feedKey) ?? '-'}`,
  )

  // 实时行情先并入合并窗口再推给计算中枢：指标跟着最新价走，但不会逐帧重算。
  const feedPump = createCalculationFeedPump({
    publish: (frame) => {
      const key = seriesSelectionKey(frame.selection)
      publishedAt.set(key, Date.now())
      diagnostics.publish(key)
      calculation.updateFeed({
        identity: frame.selection,
        dataRevision: frame.revision,
        timestamps: frame.data.map((bar) => bar.timestamp),
        data: frame.data,
        change: toComputeChange(frame.kind, frame.start, frame.revision),
        ...(frame.realtime === undefined ? {} : { realtime: frame.realtime }),
        market: { selection: frame.selection, instrument: frame.instrument },
      })
    },
    schedule: scheduleMergeWindow,
    // 背压加节奏：上一版没算完、或者离上次发布还没到该序列的间隔，就先攒着。
    // 这样重指标不会被逐帧重算，也不会被整段丢弃——成交量分布必须看到盘中数据才会长。
    ready: (feedKey) =>
      !calculation.busy(feedKey) &&
      Date.now() - (publishedAt.get(feedKey) ?? 0) >= cadenceOf(feedKey),
  })

  /** 每条序列最近一次发布的时间，用于按耗时控制节奏。 */
  const publishedAt = new Map<string, number>()

  /** 单条序列的发布间隔：算得越久，间隔越长；轻指标保持 500 毫秒。 */
  function cadenceOf(feedKey: string): number {
    const cost = calculation.cost(feedKey) ?? 0
    return Math.min(CADENCE_MAX_MS, Math.max(CALCULATION_FLUSH_MS, cost * 6))
  }

  const unsubscribeBars = data.subscribeBars((selection, update) => {
    const feedKey = seriesSelectionKey(selection)
    if (!update) {
      feedPump.forget(feedKey)
      calculation.removeFeed(feedKey)
      return
    }
    const { change, instrument, realtime } = update
    if (!change.data.length) return
    diagnostics.push(feedKey)
    feedPump.push({
      selection,
      instrument,
      data: change.data,
      kind: change.kind,
      start: change.start,
      realtime,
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
    optionFeed,
    dispose() {
      if (disposed) return
      disposed = true
      unsubscribeDefinitions()
      unsubscribeSessions()
      unsubscribeHealth()
      unsubscribeBars()
      feedPump.dispose()
      diagnostics.dispose()
      data.dispose()
      calculation.dispose()
    },
  }
}
