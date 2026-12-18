/**
 * HTTP handler 实现：把查询参数与 JSON body 映射到共享运行时。
 *
 * 这里只做输入校验与调用编排；行情取数、指标计算、品种解析都在 Core，
 * 不存在第二套缓存或计算链路。
 */
import {
  type AlertService,
  type IndicatorSeriesReader,
  type InstrumentDescriptor,
  isKLineAdjustment,
  isKLinePeriod,
  KLINE_ADJUSTMENTS,
  KNOWN_INSTRUMENT_TYPES,
  type KnownInstrumentType,
  lookupInstrumentsBySymbol,
  type MarketRuntime,
  matchesInstrumentFilter,
  ORIGINAL_BAR_AGGREGATION,
  type SymbolSpec,
  searchInstruments,
} from '@363045841yyt/klinechart-core/node'
import { HttpError } from './errors.js'
import type { HttpHandlers } from './server.js'

/** handler 的运行时依赖；全部由组合根注入。 */
export interface HttpHandlerOptions {
  readonly runtime: MarketRuntime
  readonly alerts: AlertService
  readonly indicators: IndicatorSeriesReader
  /** 进程启动时刻；健康接口从这里计算 uptime。 */
  readonly startedAt: number
}

const DEFAULT_INSTRUMENT_LIMIT = 20
const MAX_INSTRUMENT_LIMIT = 100
const DEFAULT_BARS_LIMIT = 500
const MAX_BARS_LIMIT = 10_000
const MAX_SERIES_BARS = 5_000
const MAX_SERIES_LIMIT = 5_000

/** 查询参数与 JSON body 共用的读取接口；两种来源只在取值处不同。 */
interface ParamSource {
  get(name: string): unknown
}

/** 把 URLSearchParams 适配为统一读取接口。 */
function querySource(params: URLSearchParams): ParamSource {
  return { get: (name) => params.get(name) }
}

/** 把 JSON body 适配为统一读取接口。 */
function bodySource(body: Readonly<Record<string, unknown>>): ParamSource {
  return { get: (name) => body[name] }
}

/** 必填非空字符串；URL 里的数字也按字符串接受。 */
function readString(value: unknown, name: string): string {
  if (typeof value === 'string' && value.trim() !== '') return value
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  throw new HttpError(400, 'invalid-request', `${name} must be a non-empty string`)
}

/** 可选字符串；缺省或 null 视为未提供。 */
function readOptionalString(value: unknown, name: string): string | undefined {
  if (value === undefined || value === null) return undefined
  return readString(value, name)
}

/** 可选整数；字符串与数字都接受，范围外直接 400。 */
function readOptionalInteger(
  value: unknown,
  name: string,
  min: number,
  max: number,
): number | undefined {
  if (value === undefined || value === null) return undefined
  const parsed = typeof value === 'string' && value.trim() !== '' ? Number(value) : value
  if (typeof parsed !== 'number' || !Number.isInteger(parsed) || parsed < min || parsed > max) {
    throw new HttpError(
      400,
      'invalid-request',
      `${name} must be an integer between ${min} and ${max}`,
    )
  }
  return parsed
}

/** 可选 JSON 对象；数组与标量都拒绝。 */
function readOptionalObject(
  value: unknown,
  name: string,
): Readonly<Record<string, unknown>> | undefined {
  if (value === undefined || value === null) return undefined
  if (typeof value !== 'object' || Array.isArray(value)) {
    throw new HttpError(400, 'invalid-request', `${name} must be a JSON object`)
  }
  return value as Readonly<Record<string, unknown>>
}

/** 判断字符串是否属于给定字面量白名单；用于把外部输入收窄为领域类型。 */
function isOneOf<T extends string>(values: readonly T[], value: string): value is T {
  return values.some((item) => item === value)
}

/** 读取并校验 K 线周期。 */
function readPeriod(value: unknown): string {
  const period = readString(value, 'period')
  if (!isKLinePeriod(period)) {
    throw new HttpError(
      400,
      'invalid-request',
      'period must be a canonical K-line period, for example 1, 60, 240, D, W or M',
    )
  }
  return period
}

/** 读取并校验复权方式。 */
function readAdjust(value: unknown): string {
  const adjust = readString(value, 'adjust')
  if (!isKLineAdjustment(adjust)) {
    throw new HttpError(
      400,
      'invalid-request',
      `adjust must be one of: ${KLINE_ADJUSTMENTS.join(', ')}`,
    )
  }
  return adjust
}

/** 读取可选的品种类型；unknown 不是有效筛选条件。 */
function readInstrumentType(value: unknown): KnownInstrumentType | undefined {
  const raw = readOptionalString(value, 'instrumentType')
  if (raw === undefined) return undefined
  if (!isOneOf(KNOWN_INSTRUMENT_TYPES, raw)) {
    throw new HttpError(
      400,
      'invalid-request',
      `instrumentType must be one of: ${KNOWN_INSTRUMENT_TYPES.join(', ')}`,
    )
  }
  return raw
}

/** 从外部输入解析目标品种；零命中、多命中与查询失败分别给出不同状态。 */
async function resolveInstrument(
  runtime: MarketRuntime,
  query: {
    readonly source: string
    readonly symbol: string
    readonly instrumentId?: string
    readonly exchange?: string
    readonly instrumentType?: KnownInstrumentType
  },
  signal: AbortSignal,
): Promise<InstrumentDescriptor> {
  const result = await lookupInstrumentsBySymbol(runtime.market.registry, {
    symbol: query.symbol,
    sources: [query.source],
    signal,
  })
  // 同一代码可能命中多个品种（例如 Binance 现货与永续）；精确 id 优先于其它筛选。
  const candidates =
    query.instrumentId === undefined
      ? result.instruments
      : result.instruments.filter((instrument) => instrument.id === query.instrumentId)
  const matches = candidates.filter((instrument) =>
    matchesInstrumentFilter(instrument, {
      ...(query.exchange === undefined ? {} : { exchange: query.exchange }),
      ...(query.instrumentType === undefined ? {} : { instrumentType: query.instrumentType }),
    }),
  )
  if (matches.length === 1) return matches[0]!
  if (matches.length > 1) {
    throw new HttpError(
      409,
      'instrument-ambiguous',
      `${matches.length} instruments match "${query.symbol}"`,
      matches,
    )
  }
  // 有源查询失败时不能断言“不存在”，把上游失败原样带出。
  if (result.failedSources.length > 0) {
    throw new HttpError(
      502,
      'instrument-lookup-failed',
      `Instrument lookup failed for: ${result.failedSources.join(', ')}`,
    )
  }
  throw new HttpError(
    404,
    'instrument-not-found',
    `Instrument "${query.symbol}" was not found in source "${query.source}"`,
  )
}

/** 解析品种、周期与复权，供 K 线与指标接口共用。 */
async function resolveSpec(
  runtime: MarketRuntime,
  source: ParamSource,
  signal: AbortSignal,
): Promise<SymbolSpec> {
  const sourceId = readString(source.get('source'), 'source')
  const symbol = readString(source.get('symbol'), 'symbol')
  const instrumentId = readOptionalString(source.get('instrumentId'), 'instrumentId')
  const exchange = readOptionalString(source.get('exchange'), 'exchange')
  const instrumentType = readInstrumentType(source.get('instrumentType'))
  const period = readPeriod(source.get('period'))
  const adjust = readAdjust(source.get('adjust'))
  const instrument = await resolveInstrument(
    runtime,
    {
      source: sourceId,
      symbol,
      ...(instrumentId === undefined ? {} : { instrumentId }),
      ...(exchange === undefined ? {} : { exchange }),
      ...(instrumentType === undefined ? {} : { instrumentType }),
    },
    signal,
  )
  return { instrument, period, adjust }
}

/** 创建 HTTP handler；依赖全部显式传入。 */
export function createHttpHandlers(options: HttpHandlerOptions): HttpHandlers {
  const { runtime, alerts, indicators, startedAt } = options
  return {
    health() {
      return {
        ok: true,
        uptimeMs: Date.now() - startedAt,
        sources: runtime.market.registry.getAll().map((provider) => ({
          id: provider.source.id,
          enabled: runtime.market.registry.getConfig(provider.source.id).enabled,
        })),
      }
    },
    rules: () => alerts.rules.peek(),
    triggers: () => alerts.triggers.peek(),
    async instruments(query, signal) {
      const keyword = readString(query.get('keyword'), 'keyword')
      const source = readOptionalString(query.get('source'), 'source')
      const limit =
        readOptionalInteger(query.get('limit'), 'limit', 1, MAX_INSTRUMENT_LIMIT) ??
        DEFAULT_INSTRUMENT_LIMIT
      return searchInstruments(runtime.market.registry, {
        keyword,
        limit,
        ...(source === undefined ? {} : { sources: [source] }),
        signal,
      })
    },
    async bars(query, signal) {
      const spec = await resolveSpec(runtime, querySource(query), signal)
      const limit =
        readOptionalInteger(query.get('limit'), 'limit', 1, MAX_BARS_LIMIT) ?? DEFAULT_BARS_LIMIT
      const before = readOptionalInteger(query.get('before'), 'before', 0, Number.MAX_SAFE_INTEGER)
      return runtime.data.read({
        spec,
        aggregation: ORIGINAL_BAR_AGGREGATION,
        limit,
        ...(before === undefined ? {} : { beforeTimestamp: before }),
        signal,
      })
    },
    indicators() {
      return runtime.definitions.readIndicatorDescriptors().map((descriptor) => ({
        id: runtime.definitions.resolveCanonicalId(descriptor),
        ...descriptor,
      }))
    },
    async indicatorSeries(body, signal) {
      if (typeof body !== 'object' || body === null || Array.isArray(body)) {
        throw new HttpError(400, 'invalid-body', 'Request body must be a JSON object')
      }
      const source = bodySource(body as Readonly<Record<string, unknown>>)
      const spec = await resolveSpec(runtime, source, signal)
      const definitionId = readString(source.get('definition'), 'definition')
      const inputs = readOptionalObject(source.get('inputs'), 'inputs')
      const bars = readOptionalInteger(source.get('bars'), 'bars', 1, MAX_SERIES_BARS)
      const limit = readOptionalInteger(source.get('limit'), 'limit', 1, MAX_SERIES_LIMIT)
      return indicators.read(
        {
          spec,
          definitionId,
          ...(inputs === undefined ? {} : { inputs }),
          ...(bars === undefined ? {} : { bars }),
          ...(limit === undefined ? {} : { limit }),
        },
        signal,
      )
    },
  }
}
