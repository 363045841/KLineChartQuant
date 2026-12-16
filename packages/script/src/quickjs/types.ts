/** QuickJS 脚本执行的输入与选项契约。 */

import type {
  Format,
  ScriptDefinitionKind,
  InputSchema,
} from '@363045841yyt/klinechart-plot-contracts'
import type { Bar } from '../contracts/input.js'
import type { LogEvent } from '../contracts/log.js'
import type { ScriptSessionOutput } from '../execution/session/types.js'
import type { ScriptRequestContext, SecurityRequest } from '../request/types.js'

/** 可以在脚本中作为 `params` 读取的输入值。 */
export type ScriptParamValue = number | string | boolean

/** 当前指标 API 版本；旧脚本没有声明时按 1 处理，注册期直接拒绝。 */
export const INDICATOR_API_VERSION = 2

/**
 * @summary 渲染位置
 *
 * 指标渲染位置；脚本声明、编辑器与宿主共用同一组取值。
 */
export enum Position {
  /**
   * 叠加到主图。
   * @summary 主图
   */
  main = 'main',
  /**
   * 独立副图。
   * @summary 副图
   */
  sub = 'sub',
}

/** VM 库文件；源码通过 defineLibrary(name, exports) 声明公开成员。 */
export interface QuickJSLibrary {
  readonly name: string
  readonly source: string
}

/** 从完整脚本文件声明中读取的元数据，函数仍留在 VM 内执行。 */
export type QuickJSScriptDefinition = ScriptDefinitionKind & {
  /** 指标 API 版本；宿主按 INDICATOR_API_VERSION 校验，缺失按 1 处理。 */
  readonly version: number
  /** 稳定身份与选择器短名；注册身份由宿主维护。 */
  readonly name: string
  /** 指标选择器/图例显示的长名称；缺省用 name。 */
  readonly title?: string
  /** 指标选择器里的说明文本；缺省不展示说明。 */
  readonly info?: string
  /**
   * 指标渲染位置；警报不声明该字段。
   *
   * | 取值 | 含义 |
   * | --- | --- |
   * | `Position.main` | 叠加到主图，与 K 线共用主图价格轴 |
   * | `Position.sub` | 独立副图 |
   */
  readonly position?: Position
  /** 指标级数值格式；驱动副图轴与图例显示，缺省按价格。 */
  readonly format?: Format
  /** 可保留的 line 对象数；默认 50，范围 1..2000。 */
  readonly maxLinesCount?: number
  /** 可保留的 Box 数量；默认值与范围由公共 drawing 契约管理。 */
  readonly maxBoxesCount?: number
  /** 可保留的 Label 数量。 */
  readonly maxLabelsCount?: number
  /** 选择器分区；缺省进「指标」，`'scripts'` 进「用户自定义脚本」。 */
  readonly panelSection?: import('@363045841yyt/klinechart-plot-contracts').IndicatorPanelSection
  /** 声明脚本读取期权快照；宿主仅在为 true 时预取。 */
  readonly option?: boolean
  readonly inputs: InputSchema<Record<string, ScriptParamValue>>
}

/** 一次 QuickJS 脚本运行的配置。 */
export interface QuickJSRunOptions {
  readonly onLog?: (event: LogEvent) => void
  readonly requestContext?: ScriptRequestContext
  /** 完整 TS 文件，通过 defineIndicator 声明元数据与 onBar。 */
  readonly source: string
  /** 已加载的行情，按时间升序。 */
  readonly bars: readonly Bar[]
  /** 本次行情变化；缺省按 reset 处理。 */
  readonly change?: import('@363045841yyt/klinechart-plot-contracts').ComputeChange
  /** 脚本参数，作为全局 `params` 注入。 */
  readonly params?: Readonly<Record<string, ScriptParamValue>>
  readonly libraries?: readonly QuickJSLibrary[]
  /** 单次执行时限（毫秒）；缺省 10 秒。 */
  readonly timeoutMs?: number
}

/** 一次常驻运行的输入；变化由数据层显式给出。 */
export interface PreparedScriptRunInput {
  readonly bars: readonly Bar[]
  readonly change: import('@363045841yyt/klinechart-plot-contracts').ComputeChange
  readonly params?: Readonly<Record<string, ScriptParamValue>>
  readonly context?: ScriptRequestContext
  readonly realtime?: import('@363045841yyt/klinechart-plot-contracts').ScriptRealtimeBar
}

/** 一个源码版本的常驻执行会话；编译与运行态跨 tick 复用，释放时统一销毁。 */
export interface PreparedScript {
  readonly definition: QuickJSScriptDefinition
  requests(
    params?: Readonly<Record<string, ScriptParamValue>>,
    symbol?: string,
  ): readonly SecurityRequest[]
  /** 完整会话输出：完整绘图 + 本次增量 + 实时警报事件。 */
  run(input: PreparedScriptRunInput): ScriptSessionOutput
  dispose(): void
}
