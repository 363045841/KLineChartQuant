/**
 * 协议通用 Provider 装配器：把任意 Transport 组装为标准 MarketDataProvider
 * 后端只要实现该契约即可接入数据，接入方仅需提供 source 元信息与可选的本地规则
 */

import { createMissingSessionError, ERROR_CODES, KLineChartError } from '@/errors.js'
import { MarketSessionRegistry } from '@/foundation/config/marketSession/marketSessionRegistry.js'
import type { KLineData, TimeShareData } from '@/foundation/types/bar.js'

import type {
  BarQuery,
  BarSeries,
  DataSourceDescriptor,
  InstrumentDescriptor,
  InstrumentSearchQuery,
  MarketDataProvider,
  TimeShareQuery,
  TimeShareRangeQuery,
  VolumeUnit,
} from '../../types.js'
import { InstrumentType, isFilterableInstrumentType } from '../../types.js'
import type { FootprintSeries } from '../../../footprint/types.js'
import {
  barsLimit,
  instrumentServes,
  readInstrumentCapabilities,
  readSourceCapabilities,
  supportsTradingCalendar,
} from '../../capability.js'
import type {
  MarketDataTransport,
  ProtocolFootprintBar,
  ProtocolFootprintCell,
  ProtocolFootprintSeries,
  ProtocolInstrumentDescriptor,
  ProtocolKLineItem,
  ProtocolTimeShareItem,
} from '../types.js'

export interface MarketDataProviderOptions {
  // 数据源元信息；marketSessions 中声明的会话会注册进本地会话表
  source: DataSourceDescriptor
  // 传输实现，负责 wire 语义
  transport: MarketDataTransport
  // 成交量单位兜底推断；后端未返回 volumeUnit 时使用
  resolveVolumeUnit?: (instrument: InstrumentDescriptor) => VolumeUnit | undefined
}

/** 协议数组守卫；返回带元素类型的谓词，避免 Array.isArray 把元素退化成 any。 */
function isProtocolFootprintBars(value: unknown): value is ReadonlyArray<ProtocolFootprintBar> {
  return Array.isArray(value)
}

function isProtocolFootprintCells(value: unknown): value is ReadonlyArray<ProtocolFootprintCell> {
  return Array.isArray(value)
}

/** 把协议足迹投影为领域模型；形状不合法视为协议错误，不做静默修补。 */
function mapFootprintSeries(series: ProtocolFootprintSeries): FootprintSeries {
  if (
    typeof series.rowSize !== 'string' ||
    series.rowSize === '' ||
    !Number.isFinite(series.applied.from) ||
    !Number.isFinite(series.applied.to) ||
    !isProtocolFootprintBars(series.bars)
  ) {
    throw new KLineChartError(ERROR_CODES.FETCH_FAILED, '足迹响应头不符合协议')
  }
  const bars = series.bars.map((bar) => {
    if (
      !Number.isSafeInteger(bar.timestamp) ||
      !Number.isFinite(bar.from) ||
      !Number.isFinite(bar.to) ||
      !isProtocolFootprintCells(bar.cells)
    ) {
      throw new KLineChartError(ERROR_CODES.FETCH_FAILED, '足迹 bar 不符合协议')
    }
    const cells = bar.cells.map((cell) => {
      const tier = Number(cell.tier)
      if (
        !Number.isSafeInteger(tier) ||
        typeof cell.price !== 'string' ||
        typeof cell.bid !== 'string' ||
        typeof cell.ask !== 'string' ||
        typeof cell.bidTurnover !== 'string' ||
        typeof cell.askTurnover !== 'string'
      ) {
        throw new KLineChartError(ERROR_CODES.FETCH_FAILED, '足迹档位不符合协议')
      }
      return {
        tier,
        price: cell.price,
        bid: cell.bid,
        ask: cell.ask,
        bidTurnover: cell.bidTurnover,
        askTurnover: cell.askTurnover,
      }
    })
    return { timestamp: bar.timestamp, from: bar.from, to: bar.to, cells }
  })
  return {
    rowSize: series.rowSize,
    volumeUnit: series.volumeUnit,
    applied: { from: series.applied.from, to: series.applied.to },
    bars,
  }
}

// 命中 A 股会话的品种按手（lot）计量的兜底规则。
const CN_SESSION_ID = 'CN'

// 默认成交量单位兜底：CN 市场非指数品种按手计，其余保持未知
function defaultResolveVolumeUnit(instrument: InstrumentDescriptor): VolumeUnit | undefined {
  return instrument.sessionId === CN_SESSION_ID &&
    instrument.instrumentType !== InstrumentType.Index
    ? 'lot'
    : undefined
}

/**
 * 将品种响应转换为前端领域模型。
 * 能力声明不合法的品种不可用于路由，返回 undefined 交由调用方丢弃，
 * 而不是让整份目录因一个坏条目失败。
 */
function mapInstrument(item: ProtocolInstrumentDescriptor): InstrumentDescriptor | undefined {
  const capabilities = readInstrumentCapabilities(item.capabilities)
  if (capabilities === undefined) return undefined
  return {
    id: item.id,
    // wire 字段名由后端 Go 结构体绑定，领域层统一叫 source。
    source: item.sourceId,
    symbol: item.symbol,
    name: item.name,
    // 旧方言连接器不报 instrumentType；缺省归为 unknown 而不是留空，
    // 否则持久化的品种规格过不了 isSymbolSpec，标签记录会整体失效。
    instrumentType: item.instrumentType ?? InstrumentType.Unknown,
    exchange: item.exchange,
    sessionId: item.sessionId,
    currency: item.currency,
    tickSize: item.tickSize,
    lotSize: item.lotSize,
    ...(item.logoUrl?.trim() ? { logoUrl: item.logoUrl.trim() } : {}),
    providerRef: item.providerRef,
    capabilities,
  }
}

// 将 K 线条目映射为核心 KLineData；品种属于序列身份，不重复写进每根 bar。
function mapBar(item: ProtocolKLineItem): KLineData {
  return {
    timestamp: item.timestamp,
    open: item.open,
    high: item.high,
    low: item.low,
    close: item.close,
    volume: item.volume,
    turnover: item.turnover,
    amplitude: item.amplitude,
    changePercent: item.changePercent,
    changeAmount: item.changeAmount,
    turnoverRate: item.turnoverRate,
  }
}

// 将分时条目映射为核心 TimeShareData
function mapTimeShare(item: ProtocolTimeShareItem): TimeShareData {
  return {
    timestamp: item.timestamp,
    price: item.price,
    average: item.average,
    volume: item.volume,
    amount: item.amount,
  }
}

// 创建基于该协议的标准 MarketDataProvider
export function createMarketDataProvider(options: MarketDataProviderOptions): MarketDataProvider {
  const { source, transport } = options
  const sessions = new MarketSessionRegistry(source.marketSessions)
  const resolveVolumeUnit = options.resolveVolumeUnit ?? defaultResolveVolumeUnit

  // 读取品种会话时区，缺失或未注册时拒绝请求
  function getInstrumentTimeZone(instrument: InstrumentDescriptor): string {
    if (!instrument.sessionId) {
      throw createMissingSessionError(source.id, instrument.id)
    }
    return sessions.getRequired(instrument.sessionId).timeZone
  }

  // 校验请求品种属于本源且声明了对应能力
  function assertCapability(
    instrument: InstrumentDescriptor,
    capability: 'bars' | 'timeShare' | 'timeShareRange',
  ): void {
    if (
      instrument.source === source.id &&
      instrumentServes({ instrument: instrument.capabilities }, capability)
    )
      return
    throw new KLineChartError(
      ERROR_CODES.UNSUPPORTED_CAPABILITY,
      `[${source.id}] instrument ${instrument.id} does not support ${capability}`,
    )
  }

  return {
    source,
    ...(transport.fetchFootprintRange
      ? {
          footprint: {
            async fetch(query) {
              const result = await transport.fetchFootprintRange!(
                {
                  sourceId: source.id,
                  instrument: {
                    id: query.instrument.id,
                    symbol: query.instrument.symbol,
                    exchange: query.instrument.exchange,
                    providerRef: query.instrument.providerRef,
                  },
                  rowSize: query.rowSize,
                  ranges: query.ranges,
                },
                query.signal,
              )
              return mapFootprintSeries(result)
            },
          },
        }
      : {}),

    // 探测只回答源是否可用；回报的声明只供展示与源列表，不写回路由状态。
    async probe(signal) {
      const startedAt = Date.now()
      try {
        const result = await transport.probe(source.id, signal)
        const capabilities = readSourceCapabilities(result.capabilities)
        return {
          status: result.status,
          checkedAt: result.checkedAt,
          latencyMs: Date.now() - startedAt,
          ...(result.message === undefined ? {} : { message: result.message }),
          ...(capabilities === undefined ? {} : { capabilities }),
        }
      } catch (error) {
        return {
          status: 'offline',
          checkedAt: Date.now(),
          latencyMs: Date.now() - startedAt,
          message: error instanceof Error ? error.message : String(error),
        }
      }
    },

    catalog: {
      // 通过 instruments/search 搜索并归一化品种目录
      async search(query: InstrumentSearchQuery) {
        const result = await transport.searchInstruments(
          {
            sourceId: source.id,
            keyword: query.keyword,
            limit: query.limit,
            instrumentTypes: query.instrumentTypes,
          },
          query.signal,
        )
        const instruments = result.items.flatMap((item) => {
          const instrument = mapInstrument(item)
          return instrument === undefined ? [] : [instrument]
        })
        // unknown 不参与筛选：请求携带 unknown 时按无条件处理，避免误杀已归一化的同代码品种。
        const allowed = new Set<InstrumentType>(
          (query.instrumentTypes ?? []).filter(isFilterableInstrumentType),
        )
        if (allowed.size === 0) return instruments
        return instruments.filter((instrument) => allowed.has(instrument.instrumentType))
      },
    },

    bars: {
      // 通过 bars endpoint 拉取标准 K 线
      async fetch(query: BarQuery) {
        assertCapability(query.instrument, 'bars')
        const timeZone = getInstrumentTimeZone(query.instrument)
        // 源级与品种级声明取更严的单页上限；都没有声明时按调用方请求。
        const declaredLimit = barsLimit({
          source: source.capabilities,
          instrument: query.instrument.capabilities,
        })
        const limit =
          declaredLimit === undefined ? query.limit : Math.min(query.limit, declaredLimit)
        const result = await transport.fetchBars(
          {
            sourceId: source.id,
            instrument: {
              id: query.instrument.id,
              symbol: query.instrument.symbol,
              exchange: query.instrument.exchange,
              providerRef: query.instrument.providerRef,
            },
            period: query.period,
            adjustment: query.adjustment,
            barAggregation: query.barAggregation,
            limit,
            ...(query.beforeTimestamp === undefined
              ? {}
              : { beforeTimestamp: query.beforeTimestamp }),
          },
          query.signal,
        )
        return {
          instrumentId: query.instrument.id,
          period: query.period,
          adjustment: query.adjustment,
          barAggregation: result.barAggregation,
          timezone: result.timezone || timeZone,
          volumeUnit: result.volumeUnit ?? resolveVolumeUnit(query.instrument),
          data: result.items.map((item) => mapBar(item)),
          olderData: result.olderData,
        }
      },
    },

    ...(transport.fetchTradingCalendar
      ? {
          tradingCalendar: {
            async fetch(query) {
              assertCapability(query.instrument, 'bars')
              if (
                !query.instrument.capabilities.bars ||
                !supportsTradingCalendar({ instrument: query.instrument.capabilities })
              ) {
                throw new KLineChartError(
                  ERROR_CODES.UNSUPPORTED_CAPABILITY,
                  `[${source.id}] trading calendar is unavailable`,
                )
              }
              return transport.fetchTradingCalendar!(
                {
                  sourceId: source.id,
                  instrument: {
                    id: query.instrument.id,
                    symbol: query.instrument.symbol,
                    exchange: query.instrument.exchange,
                    providerRef: query.instrument.providerRef,
                  },
                  period: query.period,
                  adjustment: query.adjustment,
                  barAggregation: query.barAggregation,
                  anchorTimestamp: query.anchorTimestamp,
                  count: query.count,
                },
                query.signal,
              )
            },
          },
        }
      : {}),

    timeShare: {
      // 通过 timeshare endpoint 拉取标准分时
      async fetch(query: TimeShareQuery) {
        assertCapability(query.instrument, 'timeShare')
        const timezone = getInstrumentTimeZone(query.instrument)
        const result = await transport.fetchTimeShare(
          {
            sourceId: source.id,
            instrument: {
              id: query.instrument.id,
              symbol: query.instrument.symbol,
              exchange: query.instrument.exchange,
              providerRef: query.instrument.providerRef,
            },
            tradingDate: query.tradingDate,
          },
          query.signal,
        )
        return {
          instrumentId: query.instrument.id,
          tradingDate: query.tradingDate,
          timezone: result.timezone || timezone,
          preClose: result.preClose,
          volumeUnit: result.volumeUnit ?? resolveVolumeUnit(query.instrument),
          data: result.items.map(mapTimeShare),
        }
      },
    },
    ...(transport.fetchTimeShareRange
      ? {
          timeShareRange: {
            // 通过 timeshare/range endpoint 拉取多个实际交易日的标准分时。
            async fetch(query: TimeShareRangeQuery) {
              assertCapability(query.instrument, 'timeShareRange')
              const capability = query.instrument.capabilities.timeShareRange
              if (!capability || query.days > capability.maxTradingDays) {
                throw new KLineChartError(
                  ERROR_CODES.UNSUPPORTED_CAPABILITY,
                  `[${source.id}] instrument ${query.instrument.id} does not support ${query.days} trading days`,
                )
              }
              const timezone = getInstrumentTimeZone(query.instrument)
              const result = await transport.fetchTimeShareRange!(
                {
                  sourceId: source.id,
                  instrument: {
                    id: query.instrument.id,
                    symbol: query.instrument.symbol,
                    exchange: query.instrument.exchange,
                    providerRef: query.instrument.providerRef,
                  },
                  endTradingDate: query.endTradingDate,
                  days: query.days,
                },
                query.signal,
              )
              return {
                instrumentId: query.instrument.id,
                timezone: result.timezone || timezone,
                requestedDays: result.requestedDays,
                olderData: result.olderData,
                days: result.days.map((day) => ({
                  tradingDate: day.tradingDate,
                  preClose: day.preClose,
                  data: day.items.map(mapTimeShare),
                })),
              }
            },
          },
        }
      : {}),
  }
}
