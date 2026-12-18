/**
 * 脚本行情读取：按请求范围从统一行情服务分页取数，再投影成脚本 Bar。
 *
 * 只读历史、不建立订阅；同一页的缓存与在途请求由行情服务负责合并。
 */
import {
  type Bar,
  DEFAULT_AUTO_DETAIL_BARS,
  DEFAULT_INTRABAR_LIMIT,
  DEFAULT_REQUEST_BARS,
  type IndicatorBarsRequest,
  timeValue,
} from '@363045841yyt/klinechart-plot-contracts'
import {
  type KLineAdjustment,
  type KLinePeriod,
  OLDER_DATA_STATUS,
} from '@/data/provider/types.js'
import { compareKLinePeriod } from '@363045841yyt/klinechart-plot-contracts'
import type { MarketDataService } from '@/data/service/index.js'
import type { MarketSessionRegistry } from '@/foundation/config/marketSession/marketSessionRegistry.js'
import type { KLineData } from '@/foundation/types/price.js'
import type { ScriptMarketIdentity } from '../../../data/series/types.js'
import { resolveAutoDetail } from './autoDetail.js'
import { marketClock, projectIndicatorBars } from './projectBars.js'
import { assertSecurityPeriod, requestPeriod } from './requestPeriod.js'

interface IndicatorBarsDependencies {
  readonly data: MarketDataService
  readonly sessions: MarketSessionRegistry
}

/**
 * 单页根数：优先用品种声明的连接器上限，缺省沿用请求根数。
 *
 * 明细页只能按游标串行拉取，单页太小会把一次覆盖数万根的请求拆成上百次往返；
 * 上限归品种能力描述，不在脚本层再写一个常量。
 */
function pageLimitOf(session: ScriptMarketIdentity): number {
  const declared = session.instrument.capabilities.bars?.maxBarsPerRequest
  return declared !== undefined && Number.isFinite(declared) && declared > 0
    ? Math.floor(declared)
    : DEFAULT_REQUEST_BARS
}

/** 读取脚本所需 K 线；范围不足时继续向前翻页，直到满足或数据源耗尽。 */
export async function readIndicatorBars(
  deps: IndicatorBarsDependencies,
  bars: readonly KLineData[],
  request: IndicatorBarsRequest,
  session: ScriptMarketIdentity | null,
  signal?: AbortSignal,
): Promise<readonly Bar[]> {
  signal?.throwIfAborted()
  if (!session) throw new Error('Request 没有有效的行情会话')
  if (!bars.length) return []

  let period: KLinePeriod
  let budget: number
  let explicitBars: number | undefined
  if ('calcLookbackMinutes' in request) {
    // 「自动」由宿主解析：候选周期来自当前品种能力声明，主图周期定明细下限，根数预算兜底。
    if (request.mode !== 'lower_tf') {
      throw new TypeError('周期 auto 只能用于 request.securityLowerTf')
    }
    const resolved = resolveAutoDetail(
      session.selection.period,
      deps.data.supportedBarPeriods({
        instrument: session.instrument,
        period: session.selection.period,
        adjust: session.selection.adjustment,
      }),
      request.calcLookbackMinutes,
      request.maxBars ?? DEFAULT_AUTO_DETAIL_BARS,
    )
    period = resolved.period
    budget = Math.min(resolved.bars, DEFAULT_INTRABAR_LIMIT)
  } else {
    period = requestPeriod(request.timeframe)
    explicitBars = request.calcBarsCount
    budget = Math.min(explicitBars, DEFAULT_INTRABAR_LIMIT)
  }

  if (request.mode !== 'lower_tf') assertSecurityPeriod(period, session.selection.period)
  if (request.mode === 'lower_tf' && compareKLinePeriod(period, session.selection.period) > 0) {
    if (request.ignoreInvalidTimeframe) return []
    throw new TypeError('securityLowerTf的周期不能高于主图')
  }

  const from = bars[0]!.timestamp
  const to = bars[bars.length - 1]!.timestamp
  const source = request.source ?? session.instrument.source
  const adjustment: KLineAdjustment = session.selection.adjustment
  const aggregation = session.selection.aggregation
  const limit =
    request.mode === 'lower_tf' ? Math.min(pageLimitOf(session), budget) : (explicitBars ?? budget)
  const clock = marketClock(session, deps.sessions)
  if (request.mode === 'lower_tf' && !clock) {
    throw new Error('低周期明细需要品种的市场时段配置')
  }

  const sameInstrument =
    request.symbol === session.instrument.symbol && source === session.instrument.source
  let cursor =
    request.mode === 'lower_tf'
      ? timeValue(clock!, 'close', session.selection.period, to)
      : undefined
  const collected: KLineData[] = []

  for (;;) {
    const page = sameInstrument
      ? await deps.data.read({
          spec: { instrument: session.instrument, period, adjust: adjustment },
          aggregation,
          limit,
          ...(cursor === undefined ? {} : { beforeTimestamp: cursor }),
          ...(signal === undefined ? {} : { signal }),
        })
      : await deps.data.readSymbol({
          source,
          symbol: request.symbol,
          period,
          adjustment,
          aggregation,
          limit,
          ...(cursor === undefined ? {} : { beforeTimestamp: cursor }),
          ...(signal === undefined ? {} : { signal }),
        })
    signal?.throwIfAborted()
    collected.unshift(...page.data)

    const warmup = collected.filter((bar) => bar.timestamp < from).length
    const covered =
      request.mode === 'lower_tf'
        ? collected.length >= budget || (page.data[0]?.timestamp ?? Infinity) <= from
        : warmup >= (explicitBars ?? 0)
    if (
      covered ||
      page.data.length === 0 ||
      (page.older === OLDER_DATA_STATUS.EXHAUSTED && page.data.length < limit)
    ) {
      break
    }
    const next = page.data[0]!.timestamp
    if (cursor !== undefined && next >= cursor) throw new Error('Request 历史游标没有前进')
    cursor = next
  }

  return projectIndicatorBars(collected, request, session, clock, to)
}
