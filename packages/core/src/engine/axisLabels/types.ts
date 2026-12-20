/**
 * 轴标签模块对外契约：收集输入、列投影、标签列几何、布局结果与帧快照。
 *
 * 三条不变式：
 * - 生产者只表达轴值域里的值（价格 / 逻辑槽位）或已格式化文本，不表达像素。
 * - 每帧一次全量快照；值标签按轴身份分桶，时间标签整帧唯一。
 * - 布局只依赖标签形态与注入的列几何，不读取来源或画布；绘制只消费布局结果。
 */

import type { Format } from '@363045841yyt/klinechart-plot-contracts'
import type { PaneAxisSpec } from '@/engine/pane/axisTypes.js'
import type { VisibleRange } from '@/engine/viewport/viewport.js'
import type {
  IndicatorRenderStateReader,
  PaneInfo,
  TimeShareGeometry,
  YAxisTick,
} from '@/foundation/plugin/index.js'
import type { TimeFormatter, TimeTick } from '@/foundation/time/index.js'
import type { ChartDataView } from '@/foundation/types/chartView.js'
import type { ChartSeriesDatum } from '@/foundation/types/price.js'
import type { MarketSessionConfig } from '@/foundation/utils/sessionTimeLabels.js'
import type { TimeAxisLabel, ValueAxisLabel } from '../../foundation/types/axisLabel.js'

export type { AxisLabel, TimeAxisLabel, ValueAxisLabel } from '../../foundation/types/axisLabel.js'

/** 值轴列投影：轴值 → 纵坐标与显示文本。 */
export interface ValueAxisProjection {
  /** 轴值 → 列内纵坐标（逻辑像素）。 */
  readonly yFor: (value: number) => number
  /** 轴值 → 文本；format 为该标签的显示格式覆盖。 */
  readonly textFor: (value: number, format?: Format) => string
}

/** 时间轴列投影：连续逻辑槽位 → 列内横坐标（逻辑像素）。 */
export interface TimeAxisProjection {
  readonly xFor: (index: number) => number
}

/** 单个轴列的文字色：底色块与纯文字标签各取一种角色。 */
export interface AxisColumnPalette {
  /** 纯文字标签（刻度）的文字色。 */
  readonly text: string
  /** 带底色标签的文字色。 */
  readonly onBackground: string
}

/** 单条值轴列的几何与投影，长度单位均为逻辑像素。 */
export interface ValueAxisColumn {
  readonly dpr: number
  readonly width: number
  readonly contentTop: number
  readonly contentBottom: number
  /** 多列同侧轴中的列左偏移。 */
  readonly offsetX: number
  readonly projection: ValueAxisProjection
  readonly palette: AxisColumnPalette
}

/** 底部时间轴列的几何与投影，长度单位均为逻辑像素。 */
export interface TimeAxisColumn {
  readonly dpr: number
  readonly width: number
  readonly height: number
  readonly projection: TimeAxisProjection
  readonly palette: AxisColumnPalette
}

/** 已完成物理像素对齐前的标签底色块（列局部坐标，逻辑像素）。 */
export interface PlacedAxisBox {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
  readonly color: string
}

/** 已完成布局的单行文字（列局部坐标，逻辑像素）。 */
export interface PlacedAxisText {
  readonly text: string
  readonly x: number
  readonly y: number
  readonly bold: boolean
  readonly opacity: number
  readonly color: string
}

/**
 * 一条已布局标签的绘制描述。
 *
 * 由布局阶段一次产出，绘制阶段只做物理像素对齐与原语提交；
 * box 为 null 表示纯文字刻度，不再携带来源身份。
 */
export interface PlacedAxisLabel {
  readonly box: PlacedAxisBox | null
  readonly text: readonly PlacedAxisText[]
}

/**
 * 单帧轴标签快照：值标签按轴身份取用，时间标签整帧唯一。
 *
 * 只读；每帧由 `collectAxisLabels` 新建，帧结束后随对象释放。
 */
export interface AxisLabelsFrame {
  /** 取指定值轴的全部标签。 */
  values(axisId: string): readonly ValueAxisLabel[]
  /** 取整帧时间轴标签。 */
  times(): readonly TimeAxisLabel[]
}

/** 标签来源解析后的主题色，一帧只解析一次。 */
export interface AxisLabelColors {
  readonly crosshairBackground: string
  readonly upBackground: string
  readonly downBackground: string
}

/** 单个 Pane 的值轴标签收集输入。 */
export interface ValueAxisLabelInput {
  readonly pane: PaneInfo
  readonly axes: readonly PaneAxisSpec[]
  /** 每轴本帧刻度；键为轴身份。 */
  readonly axisTicks: ReadonlyMap<string, readonly YAxisTick[]>
  readonly data: readonly ChartSeriesDatum[]
  readonly dataView: ChartDataView
  /** 可见槽位窗口（start 含、end 不含）。 */
  readonly visibleRange: VisibleRange
  readonly indicatorState: IndicatorRenderStateReader
  /** 指针纵坐标（图表坐标）；缺省或非活动 Pane 不出十字线价签。 */
  readonly crosshairY: number | null
  readonly active: boolean
  readonly drawingLabels: readonly ValueAxisLabel[]
  readonly countdown: string | null
  readonly colors: AxisLabelColors
}

/** 底部时间轴标签收集输入；整帧唯一。 */
export interface TimeAxisLabelInput {
  readonly period: string
  readonly data: readonly ChartSeriesDatum[]
  readonly dataView: ChartDataView
  readonly marketSession?: MarketSessionConfig
  readonly timeFormatter: TimeFormatter
  readonly timeTicks: readonly TimeTick[]
  /** 五日分时的交易日几何；非五日或没有几何时为 null。 */
  readonly timeShareGeometry: TimeShareGeometry | null
  readonly timeAxisWidth: number
  readonly worldXToLogical: (worldX: number) => number | null
  readonly logicalToTime: (index: number) => number | null
  readonly crosshairIndex: number | null
  readonly drawingLabels: readonly TimeAxisLabel[]
  readonly crosshairBackground: string
}
