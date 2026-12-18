/**
 * 指标定义契约：生产方（脚本）声明「一个定义长什么样」，消费方据此运行。
 *
 * 指标与警报共用同一套执行端口，只有 `kind` 不同：
 * 指标可被实例化到图表，警报只被规则引用并消费其事件。
 */
import type { Bar } from './bar.js'
import type { Format } from './format.js'
import type { KLinePeriod } from './klinePeriod.js'
import type { IndicatorMarketContext } from './market.js'
import type { IndicatorSeries } from './plots.js'
import type { ScriptAlertEvent, ScriptAlertFrequency, AlertLineReference } from './scriptAlert.js'

/** 脚本声明种类；由使用的声明函数决定，不允许调用方自定义。 */
export type ScriptDefinitionKind =
  | { readonly kind: 'indicator'; readonly frequency?: never }
  | { readonly kind: 'alert'; readonly frequency: ScriptAlertFrequency }

/** 可序列化的脚本声明；不包含执行函数。 */
export type IndicatorSourceDefinition = ScriptDefinitionKind & {
  readonly name: string
  /** 指标选择器/图例显示的长名称；缺省用 name。 */
  readonly title?: string
  /** 指标选择器里的说明文本；缺省不展示说明。 */
  readonly info?: string
  /** 注册位置：主图叠加或独立副图；缺省为副图。警报不使用该字段。 */
  readonly position?: 'main' | 'sub'
  /** 指标级数值格式：驱动整条 y 轴与图例显示；缺省按价格。 */
  readonly format?: Format
  /** 声明脚本读取期权快照；宿主只在为 true 时预取并在期权数据刷新时重算。 */
  readonly option?: boolean
  readonly inputs: InputSchema<Record<string, number | string | boolean>>
}

/** 指标来源分类：系统内置或扩展生产者（脚本）。 */
export type IndicatorSource = 'native' | 'script'

/**
 * 选择器分区。
 *
 * 缺省进「指标」；`'scripts'` 进「用户自定义脚本」。只有一个非默认取值，
 * 因为分区是单方向的：其余所有来源都回落到指标区。
 */
export type IndicatorPanelSection = 'scripts'

/** 可编辑定义的版本化源码；随定义快照提交，消费者不能独立写入。 */
export interface IndicatorSourceDocument {
  /** 宿主授予的源码信任标记；未指定时不授予信任。 */
  readonly trusted?: boolean
  /** 脚本身份；内置源码只读，用户源码可持久化。 */
  readonly identity: 'builtin' | 'user'
  readonly revision: number
  readonly source: string
  /** 用户在文件树中的所属目录；'' 表示分组根。 */
  readonly folder: string
  readonly definition: IndicatorSourceDefinition
}

/** 输入参数的公共展示选项。 */
export interface InputOptions {
  /** 参数面板中的显示名；不填则显示参数名。 */
  readonly title?: string
}

/** 字符串输入可通过 options 渲染下拉选择。 */
export interface StringInputOptions extends InputOptions {
  readonly options?: readonly (string | InputOption)[]
}

/** 参数值与展示标签在生产者契约中定义，所有参数面板共用。 */
export interface InputOption {
  readonly value: string
  readonly label: string
}

/** 周期输入的展示选项；options 省略表示使用当前品种能力声明的周期集合。 */
export interface KLinePeriodInputOptions extends InputOptions {
  readonly options?: readonly KLinePeriod[]
}

/** 明细周期输入的展示选项；选项允许规范周期或虚拟调度值 `auto`。 */
export interface DetailPeriodInputOptions extends InputOptions {
  readonly options?: readonly (KLinePeriod | 'auto')[]
}

/** 数值输入的范围与步长。 */
export interface NumberInputOptions extends InputOptions {
  readonly min?: number
  readonly max?: number
  readonly step?: number
}

/** 周期输入的取值说明；只由周期输入工厂写入。 */
export interface PeriodInputSpec {
  /** capability 表示由宿主按当前品种能力解析；explicit 表示脚本给出显式 options。 */
  readonly scope: 'capability' | 'explicit'
  /** 是否允许明细周期虚拟值 `auto`。 */
  readonly allowAuto: boolean
}

/** 单个输入参数的声明，由 input() 工厂产出。 */
export interface InputDef<T> extends InputOptions {
  /** 默认值，同时决定参数在面板中的编辑类型。 */
  readonly default: T
  readonly options?: readonly (string | InputOption)[]
  /** 周期输入的取值声明；非周期输入不携带该字段。 */
  readonly periodInput?: PeriodInputSpec
  readonly min?: number
  readonly max?: number
  readonly step?: number
}

/** 输入声明表：键即参数名，P 为解析后的参数值类型。 */
export type InputSchema<P> = { [K in keyof P]: InputDef<P[K]> }

/** 一次计算的输出：序列与本次产生的警报事件走同一条返回通道。 */
export interface IndicatorComputeResult {
  readonly series: IndicatorSeries
  /** 本次运行产生的实时警报事件；指标通常为空。 */
  readonly alerts?: readonly ScriptAlertEvent[]
  /** 警报参考线与规则参数的绑定；指标为空。 */
  readonly alertReferences?: readonly AlertLineReference[]
}

/** 计算选项；新增字段不需要改动所有实现。 */
export interface IndicatorComputeOptions<P> {
  readonly bars: readonly Bar[]
  readonly params: P
  /** 跨品种与跨周期取数的上下文。 */
  readonly market?: IndicatorMarketContext
  /** 本次行情变化；缺省按 reset 处理。 */
  readonly change?: import('./compute.js').ComputeChange
  /** 最后一根 bar 是否为实时 bar；只有实时运行可以产生警报。 */
  readonly realtime?: import('./scriptAlert.js').ScriptRealtimeBar
}

/** 可复用的计算端口；同一个定义身份拥有独立会话。 */
export interface IndicatorCompute<P> {
  (options: IndicatorComputeOptions<P>): IndicatorComputeResult | Promise<IndicatorComputeResult>
  dispose?(): void
}

/** 指标定义：元数据、输入声明与计算端口。 */
export type IndicatorDefinition<P> = ScriptDefinitionKind & {
  /**
   * 宿主分配的稳定 ID；缺省回落到 name。
   *
   * 脚本源码只声明 name（展示名），宿主为脚本分配稳定 ID，使展示名可编辑而对外身份不变；
   * core 以该 ID 作为内部 name、pane ID 与 renderer 身份，displayName 与坐标轴标签仍取 name。
   */
  readonly id?: string
  /** 指标名称；`id` 缺省时同时作为内部身份与展示名。 */
  readonly name: string
  /** 指标选择器/图例显示的长名称；缺省用 name。 */
  readonly title?: string
  /** 指标选择器里的说明文本；缺省不展示说明。 */
  readonly info?: string
  /** 注册位置：主图叠加或独立副图；缺省放在副图。警报不使用该字段。 */
  readonly position?: 'main' | 'sub'
  /** 指标级数值格式：驱动整条 y 轴与图例显示；缺省按价格。 */
  readonly format?: Format
  /** 来源分类；缺省由消费方决定。 */
  readonly source?: IndicatorSource
  readonly document?: IndicatorSourceDocument
  /** 选择器分区；缺省进「指标」，`'scripts'` 进「用户自定义脚本」。 */
  readonly panelSection?: IndicatorPanelSection
  /** 输入参数声明。 */
  readonly inputs: InputSchema<P>
  /** 有状态的独立计算会话；最后一个消费者退出时释放运行态。 */
  readonly createCompute?: () => IndicatorCompute<P>
  readonly compute: IndicatorCompute<P>
}

/** 按输入声明取默认值，构成初始参数。 */
export function resolveInputDefaults<P>(inputs: InputSchema<P>): P {
  const params: Record<string, unknown> = {}
  for (const [key, def] of Object.entries(inputs as Record<string, InputDef<unknown>>)) {
    params[key] = def.default
  }
  return params as P
}
