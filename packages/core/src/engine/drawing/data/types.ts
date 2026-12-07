/**
 * 数据型绘图的取数契约：形状声明窗口，共享行情 API 负责取数，几何只读结果。
 *
 * 这里只有“窗口”和“状态”，没有租约、结果缓存或分页；数据始终只在行情服务的 buffer 里。
 */

import type { PrimaryRendererType } from '@/engine/chartModel/index.js'
import type { KLineData } from '@/foundation/types/price.js'

/** 一次更细周期窗口的声明；`timeframe` 允许 `'auto'`，由读取器按数据源能力解析。 */
export interface DrawingSeriesQuery {
  readonly timeframe: string
  readonly from: number
  readonly to: number
}

/** 无法提供数据的原因；每一种都由消费方映射成面向用户的提示。 */
export type DrawingSeriesUnavailable = 'none-lower' | 'too-wide' | 'fetch-failed'

/** 一个窗口的取数结果；`loading` 是唯一没有 bars 的在途状态。 */
export type DrawingSeriesState =
  | { readonly state: 'loading'; readonly timeframe: string }
  | { readonly state: 'ready'; readonly timeframe: string; readonly bars: readonly KLineData[] }
  | { readonly state: 'empty'; readonly timeframe: string }
  | { readonly state: 'unavailable'; readonly reason: DrawingSeriesUnavailable }

/** 数据型图元声明需求时可见的帧事实；几何与读取共用同一份窗口。 */
export interface DrawingDataFrame {
  readonly seriesData: readonly KLineData[]
  /** 图表一根 bar 的毫秒宽度；未知周期为 0。 */
  readonly chartBarMs: number
}

/** 绘制路径上的数据输入；命中路径不提供它，形状只画锚点几何。 */
export interface DrawingDataProjection {
  /** 本图元当前窗口的读取结果。 */
  readonly state: DrawingSeriesState
  /** 主序列渲染类型；数据型图元据此镜像图表的 K 线形态。 */
  readonly seriesRenderer: PrimaryRendererType
}

/** 单次窗口允许的 bar 上限；超过时返回 `too-wide`，由用户缩小选区。 */
export const DRAWING_SERIES_MAX_BARS = 5_000
