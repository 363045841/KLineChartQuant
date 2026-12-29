/**
 * 协议通用 Provider 装配器：把任意 Transport 组装为标准 MarketDataProvider
 * 后端只要实现该契约即可接入数据，接入方仅需提供 source 元信息与可选的本地规则
 */

import {
  createMissingSessionError,
  ERROR_CODES,
  GENERIC_ERROR_CODES,
  KLineChartError,
} from '@/errors.js'
import { MarketSessionRegistry } from '@/foundation/config/marketSession/marketSessionRegistry.js'
import type { KLineData, TimeShareData } from '@/foundation/types/bar.js'
import {
  type BarCapability,
  type BarQuery,
  type DataSourceDescriptor,
  type InstrumentCapabilities,
  type InstrumentDescriptor,
  type InstrumentSearchQuery,
  type MarketDataProvider,
  type SourceCapabilities,
  type TimeShareQuery,
  type TimeShareRangeQuery,
  type VolumeUnit,
} from '../../types.js'
import { parseKLinePeriod } from '@363045841yyt/klinechart-plot-contracts'
import { InstrumentType, isFilterableInstrumentType, isTradingDate } from '../../types.js'
import { parseFootprintSeries } from '../../../footprint/impl/parseFootprintSeries.js'
import type {
  MarketDataTransport,
  ProtocolCapabilities,
  ProtocolInstrumentDescriptor,
  ProtocolKLineItem,
  ProtocolSourceCapabilities,
  ProtocolTimeShareItem,
} from '../types.js'
import {
  barsLimit,
  instrumentServes,
  supportsTradingCalendar,
} from '../../capability.js'

export interface MarketDataProviderOptions {
  // 数据源元信息；marketSessions 中声明的会话会注册进本地会话表
  source: DataSourceDescriptor
  // 传输实现，负责 wire 语义
  transport: MarketDataTransport
  // 成交量单位兜底推断；后端未返回 volumeUnit 时使用
  resolveVolumeUnit?: (instrument: InstrumentDescriptor) => VolumeUnit | undefined
}

// 命中 A 股会话的品种按手（lot）计量的兜底规则。
const CN_SESSION_ID = 'CN'

// 默认成交量单位兜底：CN 市场非指数品种按手计，其余保持未知
function defaultResolveVolumeUnit(instrument: InstrumentDescriptor): VolumeUnit | undefined {
  return instrument.marketModelId === CN_SESSION_ID &&
    instrument.instrumentType !== InstrumentType.Index
    ? 'lot'
    : undefined
}

/** 校验并归一连接器声明的 K 线能力；非规范周期在协议边界直接拒绝。 */
function canonicalBarCapability(bars: BarCapability): BarCapability {
  return {
    ...bars,
    periods: bars.periods.map((period) => parseKLinePeriod(period).period),
  }
}

/** 校验品种能力的周期声明；只处理 bars 块，其余能力原样透传。 */
function canonicalInstrumentCapabilities(
  capabilities: InstrumentCapabilities,
): InstrumentCapabilities {
  return capabilities.bars === undefined
    ? capabilities
    : { ...capabilities, bars: canonicalBarCapability(capabilities.bars) }
}

/**
 * 把 wire 能力块映射为领域能力：周期归一化，并把 timeShare 的存在语义展开为
 * 领域的分时布尔值与可选多日上限，消费层不再理解 wire 嵌套形态。
 */
function mapCapabilities(capabilities: ProtocolCapabilities): InstrumentCapabilities {
  return {
    ...(capabilities.bars === undefined
      ? {}
      : { bars: canonicalBarCapability(capabilities.bars) }),
    ...(capabilities.tradingCalendar === true ? { tradingCalendar: true } : {}),
    ...(capabilities.timeShare === undefined
      ? {}
      : {
          timeShare: true,
          ...(capabilities.timeShare.maxTradingDays === undefined
            ? {}
            : { timeShareRange: { maxTradingDays: capabilities.timeShare.maxTradingDays } }),
        }),
    ...(capabilities.footprint === undefined ? {} : { footprint: capabilities.footprint }),
  }
}

/** 源能力由源级声明与共享数据能力组合而成。 */
function mapSourceCapabilities(capabilities: ProtocolSourceCapabilities): SourceCapabilities {
  return {
    instrumentTypes: capabilities.instrumentTypes,
    aggregations: capabilities.aggregations,
    ...mapCapabilities(capabilities.capabilities),
  }
}

/** 将已通过 Schema 守卫校验的品种 DTO 转换为前端领域模型。 */
function mapInstrument(item: ProtocolInstrumentDescriptor): InstrumentDescriptor {
  return {
    id: item.id,
    // wire 字段名由 Schema 生成；领域层统一把 sourceId 映射为 source。
    source: item.sourceId,
    symbol: item.symbol,
    name: item.name,
    instrumentType: item.instrumentType,
    exchange: item.exchange,
    marketModelId: item.marketModelId,
    currency: item.currency,
    tickSize: item.tickSize,
    lotSize: item.lotSize,
    volumeUnit: item.volumeUnit,
    ...(item.providerRef === undefined ? {} : { providerRef: item.providerRef }),
    capabilities: canonicalInstrumentCapabilities(mapCapabilities(item.capabilities)),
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
    if (!instrument.marketModelId) {
      throw createMissingSessionError(source.id, instrument.id)
    }
    return sessions.getRequired(instrument.marketModelId).timeZone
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

  const fetchFootprint = transport.fetchFootprintRange
  return {
    source,
    ...(fetchFootprint === undefined
      ? {}
      : {
          footprint: {
            async fetch(query) {
              const [firstRange, ...restRanges] = query.ranges
              if (firstRange === undefined)
                throw new KLineChartError(
                  GENERIC_ERROR_CODES.INVALID_PARAM,
                  `[${source.id}] footprint requires at least one range`,
                )
              const ranges: [
                { from: number; to: number },
                ...{ from: number; to: number }[],
              ] = [{ from: firstRange.from, to: firstRange.to }]
              for (const range of restRanges) ranges.push({ from: range.from, to: range.to })
              const result = await fetchFootprint(
                {
                  sourceId: source.id,
                  instrumentId: query.instrument.id,
                  ...(query.instrument.providerRef === undefined
                    ? {}
                    : { providerRef: query.instrument.providerRef }),
                  rowSize: query.rowSize,
                  ranges,
                },
                query.signal,
              )
              return parseFootprintSeries(result, query.rowSize)
            },
          },
        }),

    // 探测只回答源是否可用；回报的声明只供展示与源列表，不写回路由状态。
    async probe(signal) {
      const startedAt = Date.now()
      try {
        const result = await transport.probe(source.id, signal)
        return {
          status: result.status,
          checkedAt: result.checkedAt,
          latencyMs: Date.now() - startedAt,
          ...(result.message === undefined ? {} : { message: result.message }),
          ...(result.capabilities === undefined
            ? {}
            : { observedCapabilities: mapSourceCapabilities(result.capabilities) }),
          marketModels: result.marketModels,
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
            ...(query.instrumentTypes === undefined
              ? {}
              : { instrumentTypes: [...query.instrumentTypes] }),
          },
          query.signal,
        )
        const instruments = result.items.map(mapInstrument)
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
            instrumentId: query.instrument.id,
            ...(query.instrument.providerRef === undefined
              ? {}
              : { providerRef: query.instrument.providerRef }),
            period: query.period,
            adjustment: query.adjustment,
            aggregation: query.aggregation,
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
          aggregation: query.aggregation,
          timezone: timeZone,
          volumeUnit: query.instrument.volumeUnit ?? resolveVolumeUnit(query.instrument),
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
              const result = await transport.fetchTradingCalendar!(
                {
                  sourceId: source.id,
                  instrumentId: query.instrument.id,
                  ...(query.instrument.providerRef === undefined
                    ? {}
                    : { providerRef: query.instrument.providerRef }),
                  period: query.period,
                  adjustment: query.adjustment,
                  aggregation: query.aggregation,
                  anchorTimestamp: query.anchorTimestamp,
                  count: query.count,
                },
                query.signal,
              )
              return {
                anchorTimestamp: query.anchorTimestamp,
                futureTimestamps: result.futureTimestamps,
              }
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
            instrumentId: query.instrument.id,
            ...(query.instrument.providerRef === undefined
              ? {}
              : { providerRef: query.instrument.providerRef }),
            tradingDate: query.tradingDate,
          },
          query.signal,
        )
        return {
          instrumentId: query.instrument.id,
          tradingDate: query.tradingDate,
          timezone,
          preClose: result.preClose,
          volumeUnit: query.instrument.volumeUnit ?? resolveVolumeUnit(query.instrument),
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
                  instrumentId: query.instrument.id,
                  ...(query.instrument.providerRef === undefined
                    ? {}
                    : { providerRef: query.instrument.providerRef }),
                  endTradingDate: query.endTradingDate,
                  days: query.days,
                },
                query.signal,
              )
              return {
                instrumentId: query.instrument.id,
                timezone,
                requestedDays: query.days,
                olderData: result.olderData,
                days: result.days.map((day) => {
                  if (!isTradingDate(day.tradingDate))
                    throw new KLineChartError(
                      ERROR_CODES.FETCH_FAILED,
                      `[${source.id}] invalid tradingDate in timeshare range: ${day.tradingDate}`,
                    )
                  return {
                    tradingDate: day.tradingDate,
                    preClose: day.preClose,
                    data: day.items.map(mapTimeShare),
                  }
                }),
              }
            },
          },
        }
      : {}),
  }
}
