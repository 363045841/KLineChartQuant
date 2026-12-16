/**
 * 脚本取数阶段：声明请求、等待行情快照，再把目标序列的变化交给会话。
 *
 * 网络等待始终发生在池外；目标序列由本适配器持有上一份快照，变化在这里描述一次。
 */
import {
  type Bar,
  type ComputeChange,
  DEFAULT_INTRABAR_LIMIT,
  DEFAULT_REQUEST_BARS,
  type IndicatorBarsRequest,
  type IndicatorMarketContext,
  isKLineTimeframe,
  type OptionMetricsRow,
  type OptionReader,
  Timeframe,
} from '@363045841yyt/klinechart-plot-contracts'
import type { ScriptOptionContext } from '@363045841yyt/klinechart-script'
import type { ScriptWorkerPool } from '@363045841yyt/klinechart-script/worker'

/** 每个目标序列已加载的快照与修订号；由执行器持有，释放句柄时一并删除。 */
export interface RequestSnapshotState {
  readonly bars: readonly Bar[]
  readonly revision: number
}
export type RequestSnapshots = Map<string, RequestSnapshotState>

/** 单根 bar 逐字段比较；closed 的缺省与显式 undefined 保持不同语义。 */
function sameBar(previous: Bar, next: Bar): boolean {
  return (
    previous.time === next.time &&
    previous.open === next.open &&
    previous.high === next.high &&
    previous.low === next.low &&
    previous.close === next.close &&
    previous.volume === next.volume &&
    previous.closed === next.closed &&
    Object.hasOwn(previous, 'closed') === Object.hasOwn(next, 'closed')
  )
}

/** 目标序列的变化：只有追加与尾部修订可增量，其余整段重放。 */
function diffBars(
  previous: readonly Bar[] | undefined,
  next: readonly Bar[],
): Pick<ComputeChange, 'kind' | 'start'> {
  if (previous === undefined || previous.length === 0) return { kind: 'reset', start: 0 }
  if (next.length > previous.length) {
    for (let index = 0; index < previous.length; index++)
      if (!sameBar(previous[index]!, next[index]!)) return { kind: 'reset', start: 0 }
    return { kind: 'append', start: previous.length }
  }
  if (next.length === previous.length) {
    let start = next.length - 1
    while (start > 0 && sameBar(previous[start]!, next[start]!)) start--
    return { kind: 'update', start: Math.max(0, start) }
  }
  return { kind: 'reset', start: 0 }
}

/** Worker 只参与短暂的请求声明求值，网络等待始终由行情仓库负责。 */
export async function prepareScriptMarketData(
  worker: ScriptWorkerPool,
  handle: string,
  params: Readonly<Record<string, number | string | boolean>>,
  market: IndicatorMarketContext,
  tracker: RequestSnapshots,
  loadOption = false,
): Promise<ReturnType<typeof buildContext>> {
  market.signal?.throwIfAborted()
  const requests = await worker.requests(handle, {
    params,
    symbol: market.symbol,
    signal: market.signal,
  })
  const optionPromise: Promise<ScriptOptionContext | null> =
    loadOption && market.option !== null
      ? loadScriptOptionContext(market.option, market.signal)
      : Promise.resolve(null)
  const [snapshots, option] = await Promise.all([
    Promise.all(
      requests.map(async (request) => {
        const bars = await market.loadBars(toBarsRequest(request), market.signal)
        const previous = tracker.get(request.id)
        const patch = diffBars(previous?.bars, bars)
        const revision = (previous?.revision ?? 0) + 1
        const change: ComputeChange = { ...patch, revision }
        tracker.set(request.id, { bars, revision })
        return { id: request.id, bars, change }
      }),
    ),
    optionPromise,
  ])
  market.signal?.throwIfAborted()
  return buildContext(market, snapshots, option)
}

/**
 * 预取脚本所需的期权快照：最近一天的分钟快照 + 30 天的整点快照 + 历史回填 IV。
 *
 * 分钟覆盖当前时段，整点覆盖历史台阶；同 capturedAt 以分钟为准。
 */
export async function loadScriptOptionContext(
  reader: OptionReader,
  signal: AbortSignal | undefined,
): Promise<ScriptOptionContext> {
  const [minute, hourly, ivHistory] = await Promise.all([
    reader.metrics({ resolution: 'minute', days: 1, limit: 2_000 }, signal),
    reader.metrics({ resolution: 'hour', days: 30, limit: 1_000 }, signal),
    reader.ivHistory({ days: 400 }, signal),
  ])
  const byCapturedAt = new Map<number, OptionMetricsRow>()
  for (const row of hourly.rows) byCapturedAt.set(row.capturedAt, row)
  for (const row of minute.rows) byCapturedAt.set(row.capturedAt, row)
  const metrics = [...byCapturedAt.values()].sort((left, right) => left.capturedAt - right.capturedAt)
  const statuses = [minute.status, hourly.status, ivHistory.status]
  const status = statuses.includes('unavailable')
    ? 'unavailable'
    : statuses.includes('stale')
      ? 'stale'
      : 'ok'
  return {
    underlying: reader.underlying,
    status,
    metrics,
    ivHistory: ivHistory.rows,
  }
}

/**
 * 把脚本声明映射成宿主请求。
 *
 * auto 与显式周期是两种请求形态：auto 只声明窗口，显式周期只声明根数。
 * 周期合法性在这里收口，读取层不再接受未登记的值。
 *
 * @param request 脚本声明的请求
 * @returns 宿主取数请求
 */
function toBarsRequest(request: {
  readonly id: string
  readonly symbol: string
  readonly mode?: 'security' | 'lower_tf'
  readonly ignoreInvalidTimeframe?: boolean
  readonly source?: string
  readonly timeframe: string
  readonly calcBarsCount?: number
  readonly calcLookbackMinutes?: number
  readonly maxBars?: number
}): IndicatorBarsRequest {
  const base = {
    symbol: request.symbol,
    ...(request.mode === undefined ? {} : { mode: request.mode }),
    ...(request.ignoreInvalidTimeframe === undefined
      ? {}
      : { ignoreInvalidTimeframe: request.ignoreInvalidTimeframe }),
    ...(request.source === undefined ? {} : { source: request.source }),
  }
  if (request.timeframe === Timeframe.auto) {
    if (request.calcLookbackMinutes === undefined) {
      throw new Error(`周期 auto 必须同时给 calcLookbackMinutes：${request.id}`)
    }
    return {
      ...base,
      timeframe: Timeframe.auto,
      calcLookbackMinutes: request.calcLookbackMinutes,
      ...(request.maxBars === undefined ? {} : { maxBars: request.maxBars }),
    }
  }
  if (!isKLineTimeframe(request.timeframe)) {
    throw new Error(`不支持的 Request 周期：${request.timeframe}`)
  }
  return {
    ...base,
    timeframe: request.timeframe,
    calcBarsCount:
      request.calcBarsCount ??
      (request.mode === 'lower_tf' ? DEFAULT_INTRABAR_LIMIT : DEFAULT_REQUEST_BARS),
  }
}

/** 组装会话需要的请求上下文。 */
function buildContext(
  market: IndicatorMarketContext,
  snapshots: readonly {
    readonly id: string
    readonly bars: readonly Bar[]
    readonly change: ComputeChange
  }[],
  option: ScriptOptionContext | null,
) {
  return {
    symbol: market.symbol,
    time: market.time,
    tickSize: market.tickSize,
    option,
    snapshots,
  }
}
