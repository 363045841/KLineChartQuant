/**
 * 无图表指标读取契约：按品种与周期读取一次计算结果的表格视图。
 *
 * 读取方只声明品种、定义与参数；行情租约、计算提交与投影都由实现负责。
 */
import type { InstrumentDescriptor } from '@/data/provider/types.js'
import type { SymbolSpec } from '@/data/symbolSpec.js'
import type { IndicatorSeriesView } from '../projection/types.js'

/** 首屏历史根数的默认值；与警报读取使用的窗口保持一致。 */
export const INDICATOR_READ_DEFAULT_BARS = 500

/** 返回行数的默认值；计算范围不足时按实际行数返回。 */
export const INDICATOR_READ_DEFAULT_LIMIT = 500

/** 一次无图表指标读取的输入。 */
export interface IndicatorSeriesReadRequest {
  /** 品种、周期与复权；周期与复权必须显式给出。 */
  readonly spec: SymbolSpec
  /** 已注册的指标定义名或显示名。 */
  readonly definitionId: string
  /** 参数覆盖；缺省全部取定义默认值。 */
  readonly inputs?: Readonly<Record<string, unknown>>
  /** 首屏历史根数；缺省 500。 */
  readonly bars?: number
  /** 返回行数上限；缺省 500。 */
  readonly limit?: number
}

/** 一次无图表指标读取的结果：实际使用的品种、周期、时区与表格视图。 */
export interface IndicatorSeriesReadResult {
  readonly instrument: InstrumentDescriptor
  readonly period: string
  readonly timezone: string
  readonly dataRevision: number
  readonly view: IndicatorSeriesView
}

/** 无图表指标读取器；与图表、Agent 共用同一计算中枢。 */
export interface IndicatorSeriesReader {
  read(request: IndicatorSeriesReadRequest, signal: AbortSignal): Promise<IndicatorSeriesReadResult>
}
