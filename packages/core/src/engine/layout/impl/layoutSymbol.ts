/** 在布局边界投影品种身份，隔离连接器目录的字段变化。 */
import { migrateLegacyPeriod } from '@/data/provider/legacyPeriods.js'
import type { SymbolSpec } from '@/data/symbolSpec.js'
import type { LayoutDocument, LayoutSymbolSelection } from '../types.js'

/** 保存品种身份与序列选项，排除目录元数据。 */
export function layoutSymbolFromSpec(spec: SymbolSpec): LayoutSymbolSelection {
  const { instrument, ...options } = spec
  return { ...options, source: instrument.source, instrumentId: instrument.id, symbol: instrument.symbol }
}

/** 旧快照只提取身份和序列选项，缺少分类、交易所或能力与布局恢复无关。 */
export function migrateLayoutSymbol(value: unknown): LayoutDocument['currentSymbol'] {
  if (value === null || value === undefined) return value
  if (typeof value !== 'object' || !('instrument' in value)) return undefined
  const { instrument } = value
  if (typeof instrument !== 'object' || instrument === null) return undefined
  if (!('id' in instrument) || typeof instrument.id !== 'string' || !instrument.id.trim()) return undefined
  if (!('source' in instrument) || typeof instrument.source !== 'string' || !instrument.source.trim()) return undefined
  const symbol = 'symbol' in instrument && typeof instrument.symbol === 'string' ? instrument.symbol : ''
  const period = 'period' in value ? value.period : undefined
  const adjust = 'adjust' in value ? value.adjust : undefined
  const startDate = 'startDate' in value ? value.startDate : undefined
  const endDate = 'endDate' in value ? value.endDate : undefined
  const incremental = 'incremental' in value ? value.incremental : undefined
  if (
    (period !== undefined && typeof period !== 'string') ||
    (adjust !== undefined && typeof adjust !== 'string') ||
    (startDate !== undefined && typeof startDate !== 'string') ||
    (endDate !== undefined && typeof endDate !== 'string') ||
    (incremental !== undefined && typeof incremental !== 'boolean')
  ) return undefined
  return {
    source: instrument.source,
    instrumentId: instrument.id,
    symbol,
    period: period === undefined ? undefined : migrateLegacyPeriod(period),
    adjust,
    startDate,
    endDate,
    incremental,
  }
}

/** 保留无法转换的旧值，让图表显示错误且允许用户重新选择。 */
export function withLegacyLayoutSymbol<T extends LayoutDocument>(document: T, value: unknown): T {
  const currentSymbol = migrateLayoutSymbol(value)
  return { ...document, currentSymbol, ...(currentSymbol === undefined && { unreadableSymbol: value }) }
}
