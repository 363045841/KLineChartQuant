/** 市场查询工具：只读行情，参数 schema 与执行类型同源。 */
import { type Static, Type } from 'typebox'

import {
  isTradingDate,
  KLINE_ADJUSTMENTS,
  type TradingDate,
} from '../../../../data/provider/types.js'
import { ToolInputValidationError } from '../../../../foundation/agent/index.js'
import type { ChartAgentMarketCapability, ChartAgentMarketQueries } from '../../types.js'
import type { ChartToolDefinition, ChartToolMetadata } from '../types.js'
import { textResult } from './helpers.js'
import {
  InstrumentExchangeParameter,
  InstrumentSourceParameter,
  InstrumentTypeParameter,
} from './instrumentParameters.js'

const BARS_QUERY_MAX_LIMIT = 2000
const BARS_QUERY_DEFAULT_LIMIT = 200
const INSTRUMENTS_QUERY_DEFAULT_LIMIT = 10
const TIMESHARE_MAX_DAYS = 30

const TradingDateParameter = Type.String({
  pattern: '^\\d{4}-\\d{2}-\\d{2}$',
  description: 'Trading day in the instrument timezone, for example "2026-11-18".',
})

const InstrumentsQueryParameters = Type.Object(
  {
    query: Type.String({
      minLength: 1,
      description: 'Exact symbol such as "600519", or a name keyword such as "茅台".',
    }),
    sources: Type.Optional(
      Type.Array(Type.String({ minLength: 1 }), {
        description: 'Restrict the search to these sources. Omit to search every available source.',
      }),
    ),
    limit: Type.Optional(
      Type.Integer({
        minimum: 1,
        maximum: 50,
        description: 'Maximum number of matches to return. Defaults to 10.',
      }),
    ),
  },
  { additionalProperties: false },
)
type InstrumentsQueryInput = Static<typeof InstrumentsQueryParameters>

const MarketBarsQueryParameters = Type.Object(
  {
    symbol: Type.String({
      minLength: 1,
      description: 'Exact symbol as returned by instruments_query.',
    }),
    exchange: InstrumentExchangeParameter,
    instrumentType: InstrumentTypeParameter,
    period: Type.Optional(
      Type.String({
        pattern: '^(?:[1-9][0-9]*[SDWM]|[1-9][0-9]*|[SDWM])$',
        description:
          'Canonical bar period supported by the resolved source, for example "1", "60", "240", "D", "W", "M". Defaults to "D".',
      }),
    ),
    adjustment: Type.Optional(
      Type.Enum(KLINE_ADJUSTMENTS, { description: 'Price adjustment. Defaults to "none".' }),
    ),
    from: Type.Optional(
      Type.String({
        description:
          'Window start, inclusive. "YYYY-MM-DD" for daily and above; RFC 3339 with offset for intraday, for example "2026-11-18T09:30:00+08:00".',
      }),
    ),
    to: Type.Optional(
      Type.String({
        description: 'Window end, inclusive. Same format as from. Omit to end at the latest bar.',
      }),
    ),
    limit: Type.Optional(
      Type.Integer({
        minimum: 1,
        maximum: BARS_QUERY_MAX_LIMIT,
        description: `Maximum number of bars to return. Defaults to ${BARS_QUERY_DEFAULT_LIMIT}.`,
      }),
    ),
    source: InstrumentSourceParameter,
  },
  { additionalProperties: false },
)
type MarketBarsQueryInput = Static<typeof MarketBarsQueryParameters>

const MarketTimeShareQueryParameters = Type.Object(
  {
    symbol: Type.String({
      minLength: 1,
      description: 'Exact symbol as returned by instruments_query.',
    }),
    exchange: InstrumentExchangeParameter,
    instrumentType: InstrumentTypeParameter,
    tradingDate: Type.Optional(TradingDateParameter),
    days: Type.Optional(
      Type.Integer({
        minimum: 1,
        maximum: TIMESHARE_MAX_DAYS,
        description: `Number of trading days ending at tradingDate. Defaults to 1, at most ${TIMESHARE_MAX_DAYS}.`,
      }),
    ),
    source: InstrumentSourceParameter,
  },
  { additionalProperties: false },
)
type MarketTimeShareQueryInput = Static<typeof MarketTimeShareQueryParameters>

/** 日期输入已由 schema 限定格式，这里在领域边界完成真实交易日校验。 */
function requireTradingDate(value: string): TradingDate {
  if (!isTradingDate(value)) {
    throw new ToolInputValidationError(`tradingDate '${value}' is not a valid YYYY-MM-DD date.`)
  }
  return value
}

/** 当前数据源拼接能力说明，模型不需要知道这些源。 */
function withSources(
  metadata: ChartToolMetadata,
  market: ChartAgentMarketQueries,
  capability: ChartAgentMarketCapability,
): string {
  const sources = market.listSources(capability)
  const detail =
    sources.length === 0
      ? 'No source can serve this tool right now.'
      : `Available sources: ${sources
          .map((source) =>
            source.description ? `${source.id} (${source.description})` : source.id,
          )
          .join(', ')}.`
  return `${metadata.description} ${detail}`
}

export const INSTRUMENTS_QUERY_METADATA: ChartToolMetadata = {
  name: 'instruments_query',
  label: 'Query instrument',
  description:
    'Find instruments by an exact symbol or by a name keyword. Exact symbol matches win; otherwise keyword candidates are returned. When several instruments match, choose from the table or ask the user — never invent a symbol.',
  effect: 'read',
}

export const MARKET_BARS_QUERY_METADATA: ChartToolMetadata = {
  name: 'market_bars_query',
  label: 'Query market bars',
  description:
    'Fetch bars for any symbol without changing the chart. Omit every date to get the latest bars. from/to select a window: "YYYY-MM-DD" for daily and above, RFC 3339 with offset for intraday. limit caps the returned bars; truncated=true means the window was not fully covered.',
  effect: 'read',
}

export const MARKET_TIMESHARE_QUERY_METADATA: ChartToolMetadata = {
  name: 'market_timeshare_query',
  label: 'Query market time share',
  description:
    'Fetch intraday time share for any symbol. Omit tradingDate to use the latest trading day with data; days returns that many trading days ending at tradingDate, each with its own preClose. Multi-day requests need a source that supports timeShareRange.',
  effect: 'read',
}

/** 构造品种查询工具。 */
export function createInstrumentsQueryTool(market: ChartAgentMarketQueries): ChartToolDefinition {
  return {
    ...INSTRUMENTS_QUERY_METADATA,
    description: withSources(INSTRUMENTS_QUERY_METADATA, market, 'instrument'),
    parameters: InstrumentsQueryParameters,
    summarizeInput: (input) => (input as InstrumentsQueryInput).query,
    async execute(input, context) {
      const args = input as InstrumentsQueryInput
      const result = await market.lookup(
        {
          query: args.query,
          limit: args.limit ?? INSTRUMENTS_QUERY_DEFAULT_LIMIT,
          ...(args.sources === undefined ? {} : { sources: args.sources }),
        },
        context,
      )
      return textResult(result.content, result.summary)
    },
  }
}

/** 构造 K 线查询工具。 */
export function createMarketBarsQueryTool(market: ChartAgentMarketQueries): ChartToolDefinition {
  return {
    ...MARKET_BARS_QUERY_METADATA,
    description: withSources(MARKET_BARS_QUERY_METADATA, market, 'bars'),
    parameters: MarketBarsQueryParameters,
    summarizeInput: (input) => {
      const args = input as MarketBarsQueryInput
      return `${args.symbol} ${args.period ?? 'D'}`
    },
    async execute(input, context) {
      const args = input as MarketBarsQueryInput
      const result = await market.bars(
        {
          symbol: args.symbol,
          period: args.period ?? 'D',
          adjustment: args.adjustment ?? 'none',
          limit: args.limit ?? BARS_QUERY_DEFAULT_LIMIT,
          ...(args.from === undefined ? {} : { from: args.from }),
          ...(args.to === undefined ? {} : { to: args.to }),
          ...(args.source === undefined ? {} : { source: args.source }),
          ...(args.exchange === undefined ? {} : { exchange: args.exchange }),
          ...(args.instrumentType === undefined ? {} : { instrumentType: args.instrumentType }),
        },
        context,
      )
      return textResult(result.content, result.summary)
    },
  }
}

/** 构造分时查询工具。 */
export function createMarketTimeShareQueryTool(
  market: ChartAgentMarketQueries,
): ChartToolDefinition {
  return {
    ...MARKET_TIMESHARE_QUERY_METADATA,
    description: withSources(MARKET_TIMESHARE_QUERY_METADATA, market, 'timeShare'),
    parameters: MarketTimeShareQueryParameters,
    summarizeInput: (input) => {
      const args = input as MarketTimeShareQueryInput
      const days = args.days ?? 1
      return days > 1 ? `${args.symbol} x${days}` : args.symbol
    },
    async execute(input, context) {
      const args = input as MarketTimeShareQueryInput
      const result = await market.timeShare(
        {
          symbol: args.symbol,
          days: args.days ?? 1,
          ...(args.tradingDate === undefined
            ? {}
            : { tradingDate: requireTradingDate(args.tradingDate) }),
          ...(args.source === undefined ? {} : { source: args.source }),
          ...(args.exchange === undefined ? {} : { exchange: args.exchange }),
          ...(args.instrumentType === undefined ? {} : { instrumentType: args.instrumentType }),
        },
        context,
      )
      return textResult(result.content, result.summary)
    },
  }
}
