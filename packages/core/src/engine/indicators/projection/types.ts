/** 指标计算时间轴到当前展示时间轴的只读投影契约。 */
export interface IndicatorTimelineProjection {
  readonly identity: boolean
  /** 将计算时的逻辑坐标定位到当前时间轴；对应 bar 已不存在时返回 NaN。 */
  projectIndex(index: number): number
  /** 按 bar 时间身份重排数据列；未计算的展示位置留空。 */
  projectArray<T>(values: readonly T[]): readonly (T | undefined)[]
}

/** 一个可读通道；行数据按 columns 顺序追加在 index / time 之后。 */
export interface IndicatorSeriesViewColumn {
  readonly id: string
  readonly label: string
  readonly kind: string
  /** 标记类通道的位置语义；其余通道省略。 */
  readonly location?: string
  readonly text?: string
  readonly char?: string
}

/** 指标产出的绘图对象：位置由 bar 下标与时间共同表达。 */
export interface IndicatorSeriesViewObject {
  readonly kind: string
  readonly index: number | null
  readonly time: string | null
  readonly price: number | null
  readonly text: string | null
}

/** 指标产出的图表级水平线。 */
export interface IndicatorSeriesViewHLine {
  readonly id: string
  readonly price: number
  readonly title: string | null
}

/**
 * 一次指标读取的表格视图：列声明、逐 bar 行、绘图对象与水平线。
 *
 * 图表预览、Agent 工具与 HTTP 读取共用这一种形状，不各自定义投影。
 */
export interface IndicatorSeriesView {
  readonly series: {
    readonly columns: ReadonlyArray<IndicatorSeriesViewColumn>
    readonly rows: ReadonlyArray<ReadonlyArray<string | number | null>>
  }
  readonly objects: ReadonlyArray<IndicatorSeriesViewObject>
  readonly hlines: ReadonlyArray<IndicatorSeriesViewHLine>
  /** 被 limit 截断时给出省略数量；未被截断时省略。 */
  readonly truncated?: { readonly rows: number; readonly objects: number }
}
