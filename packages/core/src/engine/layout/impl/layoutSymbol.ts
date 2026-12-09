/** 在布局边界投影品种身份，隔离连接器目录的字段变化。 */
import type { SymbolSpec } from '@/data/symbolSpec.js'
import type { LayoutSymbolSelection } from '../types.js'

/** 保存品种身份与序列选项，排除目录元数据。 */
export function layoutSymbolFromSpec(spec: SymbolSpec): LayoutSymbolSelection {
  const { instrument, ...options } = spec
  return {
    ...options,
    source: instrument.source,
    instrumentId: instrument.id,
    symbol: instrument.symbol,
  }
}
