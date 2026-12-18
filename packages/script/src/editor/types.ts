/** 编辑器中的脚本全局契约；复用执行器、行情序列与绘图声明的公开类型。 */

import type {
  BarPlotOptions,
  CandlePlotOptions,
  DetailPeriodInputOptions,
  Format,
  InputDef,
  InputOptions,
  KLinePeriod,
  NumberInputOptions,
  PlotCallOptions,
  PlotDeclaration,
  ScriptAlertFrequency,
  StringInputOptions,
  KLinePeriodInputOptions,
} from '@363045841yyt/klinechart-plot-contracts'
import { INDICATOR_API_VERSION, Position } from '../quickjs/types.js'

/** 按输入类型声明默认值与对应选项，params 根据返回声明推导值类型。 */
export interface ScriptInput {
  /** Pine时段字符串，例如0930-1600，时区由time调用指定。 */
  session(value: string, options?: InputOptions): string
  /**
   * 整数输入；min、max 和 step 必须为整数。
   * @summary 整数
   */
  int(value: number, options?: NumberInputOptions): number
  /**
   * 浮点数输入，支持数值范围与步长。
   * @summary 浮点数
   */
  float(value: number, options?: NumberInputOptions): number
  /**
   * 布尔输入，在参数面板中显示开关。
   * @summary 开关
   */
  bool(value: boolean, options?: InputOptions): boolean
  /**
   * 字符串输入；提供 options 时显示下拉选项。
   * @summary 字符串
   */
  string(value: string, options?: StringInputOptions): string
  /**
   * 目标周期输入；缺省列出全部真实 K 线周期，返回值可直接传给 request.security。
   * @summary 目标周期
   */
  timeframe(value: KLinePeriod, options?: KLinePeriodInputOptions): KLinePeriod
  /**
   * 明细周期输入；在真实周期之外多一个「自动」，只用于 request.securityLowerTf。
   * @summary 明细周期
   */
  detailTimeframe(
    value: KLinePeriod | 'auto',
    options?: DetailPeriodInputOptions,
  ): KLinePeriod | 'auto'
}

/** 调用处的样式选项；绘图名称由绘图方法的位置参数提供，color 可逐点变化。 */
export type ScriptPlotOptions = PlotCallOptions

/** plot.* 返回的绘图句柄；fill 借它引用两个 Plot。 */
export interface PlotRef {
  /** 句柄所属 Plot 的 name。 */
  readonly name: string
}

/** fill 第 5 个参数的可选样式；title 缺省时按 from/to 生成填充标识。 */
export interface ScriptFillOptions {
  /** 是否绘制填充；不填则绘制。 */
  readonly visible?: boolean
}

/** 从共享声明提取对应图形的样式选项，类型由方法名确定。 */
export type PlotStyleOptions<K extends PlotDeclaration['kind']> = Omit<
  Extract<PlotDeclaration, { kind: K }>,
  'kind' | 'name'
>

/** 当前 K 线绘图入口；name 必填，null 留空；单值方法返回 PlotRef，OHLC 方法返回 void。 */
export interface ScriptPlot {
  /**
   * 输出普通折线点，跨空值连接前后有效点，对应 Pine plot.style_line。
   * @summary 折线
   */
  Line(value: number | null, name: string, options?: PlotStyleOptions<'line'>): PlotRef
  /**
   * 输出断线折线点，空值处断开，对应 Pine plot.style_linebr。
   * @summary 断线折线
   */
  LineBR(value: number | null, name: string, options?: PlotStyleOptions<'linebr'>): PlotRef
  /**
   * 输出阶梯线点，在相邻有效点的水平中点跳变，跨空值连接，对应 Pine plot.style_stepline。
   * @summary 阶梯线
   */
  StepLine(value: number | null, name: string, options?: PlotStyleOptions<'stepline'>): PlotRef
  /**
   * 输出断线阶梯线点，空值处断开，对应 Pine plot.style_steplinebr。
   * @summary 断线阶梯线
   */
  StepLineBR(value: number | null, name: string, options?: PlotStyleOptions<'steplinebr'>): PlotRef
  /**
   * 固定像素柱宽；size 接受正数像素或 ShapeSize 枚举，默认 1px。
   * @summary 柱状图(定宽)
   */
  Histogram(value: number | null, name: string, options?: PlotStyleOptions<'histogram'>): PlotRef
  /**
   * 填充当前时间槽位，左右各留 1 个物理像素，不跟随蜡烛实体宽度，不支持 size。
   * 槽宽仅有 1–2 个物理像素时取消留白，避免柱体消失或跨槽覆盖。
   * @summary 柱形图(槽位填充)
   */
  Columns(value: number | null, name: string, options?: PlotStyleOptions<'columns'>): PlotRef
  /**
   * 输出散点。
   * @summary 散点
   */
  Point(value: number | null, name: string, options?: PlotStyleOptions<'points'>): PlotRef
  /**
   * 输出形状标记；false 留空，absolute 定位时数值为价格。
   * @summary 形状标记
   */
  Shape(value: number | boolean | null, name: string, options?: PlotStyleOptions<'shape'>): PlotRef
  /**
   * 输出字符标记；false 留空，absolute 定位时数值为价格。
   * @summary 字符标记
   */
  Char(value: number | boolean | null, name: string, options?: PlotStyleOptions<'char'>): PlotRef
  /**
   * 输出数值箭头，正负决定方向，绝对值决定长度。
   * @summary 箭头
   */
  Arrow(value: number | null, name: string, options?: PlotStyleOptions<'arrow'>): PlotRef
  /**
   * 输出蜡烛；任一价格缺失时留空，实体、影线和边框可独立着色。
   * @summary 蜡烛图
   */
  Candle(
    open: number | null,
    high: number | null,
    low: number | null,
    close: number | null,
    name: string,
    options?: CandlePlotOptions,
  ): void
  /**
   * 输出美国线；左侧短横线为开盘，右侧短横线为收盘。
   * @summary 美国线(OHLC)
   */
  Bar(
    open: number | null,
    high: number | null,
    low: number | null,
    close: number | null,
    name: string,
    options?: BarPlotOptions,
  ): void
}

/** 完整脚本的声明与逐 bar 执行回调。 */
interface ScriptDeclaration {
  /** 必须写当前指标 API 版本；旧脚本没有声明时按 1 处理，注册期直接拒绝。 */
  readonly version: typeof INDICATOR_API_VERSION
  readonly name: string
  readonly title?: string
  readonly info?: string
  /** 逐根 K 线调用一次 */
  onBar(): void
}

export interface ScriptIndicatorDeclaration extends ScriptDeclaration {
  readonly position: Position
  readonly format?: Format
  /** 选择器分区；缺省进「指标」，`'scripts'` 进「用户自定义脚本」。 */
  readonly panelSection?: import('@363045841yyt/klinechart-plot-contracts').IndicatorPanelSection
  /** 声明脚本读取期权快照；宿主仅在为 true 时预取。 */
  readonly option?: boolean
  readonly maxLinesCount?: number
  readonly maxBoxesCount?: number
  readonly maxLabelsCount?: number
}

export interface ScriptAlertDeclaration extends ScriptDeclaration {
  /** 触发频率；规则不覆盖。 */
  readonly frequency: ScriptAlertFrequency
}
