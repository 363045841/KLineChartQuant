/** 对外统一 Y 轴契约；轴的配置、声明与查询全部以独立轴身份寻址。 */

import type { PriceAxisRangeMode } from '@/foundation/config/priceAxisRangeMode.js'
import type { AxisBinding } from '@/foundation/geometry/axisBinding.js'
import type { PaneAxisInfo } from '@/foundation/plugin/types.js'
import type { ChartWorkspaceId } from '@/foundation/types/chartView.js'
import type { ScaleType } from '@/foundation/types/scaleType.js'
import type { AxisColumnLayout } from '../axisWidth/types.js'
import type { PriceRange } from '../scale/index.js'
import type { AxisStateModule } from '../state/axisState.js'
import type { AxisSide } from './axisGroups.js'

/** 百分比轴基准：自动取数据，或用户固定。 */
export type AxisBase =
  | { readonly mode: 'auto' }
  | { readonly mode: 'manual'; readonly value: number }

/** 刻度与基准：只有百分比携带基准。 */
export type AxisScaleConfig =
  | { readonly type: 'linear' | 'log' }
  | { readonly type: 'percent'; readonly base: AxisBase }

/** 范围：手动模式必须给出范围；null 表示等待首帧回填。 */
export type AxisRangeConfig =
  | { readonly mode: 'all' | 'bars' | 'ratio' }
  | { readonly mode: 'manual'; readonly range: PriceRange | null }

/**
 * 一条轴的完整配置。
 *
 * 状态、布局文档与运行时共享这一份事实：读取方不查询默认值、不补字段、不降级。
 * 默认值只在轴创建时由 {@link createAxisConfig} 生成一次。
 */
export interface AxisConfig {
  readonly side: AxisSide
  readonly scale: AxisScaleConfig
  readonly range: AxisRangeConfig
}

/** 单个工作区的轴配置；键为轴身份。 */
export type AxisConfigMap = Readonly<Record<string, AxisConfig>>

/** 每个工作区各自保存完整轴配置；切换工作区只是换一份只读视图。 */
export type AxisWorkspaces = Readonly<Record<ChartWorkspaceId, AxisConfigMap>>

/** 对象对轴身份的声明；只描述事实，不携带任何配置。 */
export interface ObjectAxisSpec {
  readonly objectId: string
  readonly paneId: string
  readonly axisId: string
  /** 价格序列轴：按可见 K 线定轴并承载价格标签。 */
  readonly isPriceSeries: boolean
  readonly decimals: number
  readonly visible: boolean
  readonly format?: (value: number) => string
}

/** 合并后的窗格轴声明；配置在投影时附加。 */
export interface PaneAxisDeclaration {
  readonly paneId: string
  readonly axisId: string
  readonly isPriceSeries: boolean
  readonly decimals: number
  readonly visible: boolean
  readonly objectIds: readonly string[]
  readonly format?: (value: number) => string
}

/** 有效轴：对象声明加完整配置；仅绘图窗格的轴没有数据对象。 */
export interface PaneAxisSpec extends Omit<PaneAxisDeclaration, 'objectIds'> {
  readonly config: AxisConfig
  readonly objectIds: readonly string[]
}

/** 轴命令所需的运行时刻度资源；投影与命中只读 PaneAxisInfo。 */
export interface AxisScalePort extends PaneAxisInfo {
  translateRange(baseRange: PriceRange, deltaY: number): PriceRange
  scaleRange(baseRange: PriceRange, deltaY: number, anchorY?: number): PriceRange
}

/** 统一轴 API 所需端口；实现不直接依赖 Chart 或指标管理器。 */
export interface ObjectAxesDependencies {
  /** 当前工作区同步派生的轴声明；不携带配置，也不读上一帧投影。 */
  listAxes(): ReadonlyArray<PaneAxisDeclaration>
  getAxisPaneId(axisId: string): string | undefined
  getPane(paneId: string):
    | {
        readonly axes: ReadonlyArray<{ readonly axisId: string }>
        axis(axisId: string): AxisScalePort
      }
    | undefined
  getLayout(paneId: string): Readonly<Record<string, AxisColumnLayout>>
  /** 该轴在当前视图下可用的范围模式；校验与配置读数共用这一份。 */
  availableRangeModes(axisId: string): readonly PriceAxisRangeMode[]
  ranges: AxisStateModule
  project(): void
}

export interface AxisConfiguration {
  /** 完整配置；界面直接按它渲染勾选态。 */
  readonly config: AxisConfig
  /** 当前视图下该轴可选的范围模式；宿主按此渲染，不自行判断。 */
  readonly availableRangeModes: readonly PriceAxisRangeMode[]
  /** 是否可以在不显式传入基准的情况下选择百分比。 */
  readonly canSelectPercent: boolean
  /** 当前生效的百分比基准。非百分比模式返回 null。 */
  readonly baseValue: number | null
}

export interface ObjectAxesApi {
  list(): ReadonlyArray<AxisBinding>
  /** 未注册对象或轴均抛异常，不选择其他对象的轴。 */
  bindingFor(objectId: string): AxisBinding
  get(axisId: string): PaneAxisInfo
  configuration(axisId: string): AxisConfiguration
  /** 百分比变换需要非零基准值；轴无法自动取基准时调用方必须显式提供。 */
  setScaleType(axisId: string, type: ScaleType, baseValue?: number): void
  setRangeMode(axisId: string, mode: PriceAxisRangeMode): void
  setSide(axisId: string, side: AxisSide): void
  resetAxis(axisId: string): void
  /** 低层：按像素平移单条轴；调用方必须已切到手动模式。 */
  translate(axisId: string, deltaY: number): void
  /** 低层：按像素缩放单条轴；调用方必须已切到手动模式。 */
  scale(axisId: string, deltaY: number, anchorY?: number): void
  /**
   * 绘图区纵向平移：一次解析 Pane 的轴集合，每条手动轴只平移一次并原子提交。
   * 自动口径继续拟合，不被整图拖动固化。
   *
   * @returns 是否有轴实际移动
   */
  panPane(paneId: string, deltaY: number): boolean
  /**
   * 轴手势缩放：自动口径先用当前可见范围冻结为手动，再围绕锚点缩放。
   * A 快捷按钮读同一份轴状态，接管与缩放会在同一次提交后可见。
   */
  zoomAxis(axisId: string, deltaY: number, anchorY?: number): void
  /** 按提交后的轴列位置命中目标；列外返回 null，不选择其他轴。 */
  hitTest(paneId: string, x: number, side: AxisSide): string | null
}
