/**
 * 图表文档契约：界面上用户可控配置的唯一持久化载体。
 *
 * 轴配置属于工作区，每条轴保存完整配置；默认值只在创建时写入，读取不再补默认值。
 * 工具栏交互状态同属文档，和图表内容一起原子导出、恢复。
 */

import type { SymbolSpec } from '@/data/symbolSpec.js'
import type { ChartSettings } from '../../foundation/config/chartSettings.js'
import type { ChartWorkspaceId } from '../../foundation/types/chartView.js'
import type {
  ActiveMagnetMode,
  DrawingObject,
  DrawingToolId,
  MagnetMode,
} from '../drawing/index.js'
import type { DrawingToolbarGroupId } from '../drawing/model/impl/drawingToolbar.js'
import type { AxisConfigMap, AxisScaleConfig } from '../pane/axisTypes.js'
import type { SystemObjectSnapshot } from '../state/systemObjectState.js'
import type { SeriesViewportSnapshot } from '../viewport/viewMemory/index.js'

/** 文档格式版本；旧格式不进入运行时，存储边界之外没有兼容分支。 */
export const CHART_DOCUMENT_VERSION = 2

/** 行情目录元数据不进入布局，代码仅供旧目录接口查询和离线显示。 */
export interface LayoutSymbolSelection extends Omit<SymbolSpec, 'instrument'> {
  readonly source: string
  readonly instrumentId: string
  readonly symbol: string
}

/** 单个视图工作区中需要跨会话恢复的用户配置。 */
export interface LayoutPaneConfig {
  readonly id: string
  readonly ratio: number
  readonly visible?: boolean
  readonly minHeightPx?: number
}

export interface LayoutWorkspace {
  readonly instances: ReadonlyArray<import('../state/indicatorState.js').IndicatorInstanceConfig>
  /** 顺序、可见性和高度权重的唯一来源，与指标实现是否就绪无关。 */
  readonly paneSpecs: ReadonlyArray<LayoutPaneConfig>
  /** 每条轴的完整配置；轴身份 → 完整状态，不存在“缺字段等默认”。 */
  readonly axes: AxisConfigMap
}

/** K 线与分时工作区的完整可恢复快照。 */
export type LayoutWorkspaces = Readonly<Record<ChartWorkspaceId, LayoutWorkspace>>

/** 绘图工具栏的耐久选择；当前临时模式由运行时会话单独管理。 */
export interface LayoutInteractionConfig {
  /** 当前耐久工具；cursor/box-select/drawing tool。 */
  readonly tool: DrawingToolId
  /** 非当前绘图分组上次使用的工具。 */
  readonly groupMemory: Readonly<Partial<Record<DrawingToolbarGroupId, DrawingToolId>>>
  readonly magnetMode: MagnetMode
  /** 仅在磁吸关闭时存在的恢复档位。 */
  readonly resumeMagnetMode?: ActiveMagnetMode
  readonly continuousDrawing: boolean
  readonly globalDrawingLock: boolean
}

/**
 * 图表布局文档：界面上用户可控配置的唯一持久化载体。
 *
 * @remarks
 * 应用级/设备级偏好（自选列表、Agent 设置）不属于本文档，由各自存储管理；
 * 行情数据与运行时交互态同样不入文档。
 */
export interface LayoutDocument {
  readonly version: typeof CHART_DOCUMENT_VERSION
  /** 布局的主品种选择，省略时沿用当前选择。 */
  readonly currentSymbol?: LayoutSymbolSelection | null
  /** 无法转换的旧选择，保留到用户明确选择另一个品种。 */
  readonly unreadableSymbol?: unknown
  /** 各视图工作区的用户指标、pane 布局与轴覆盖。 */
  readonly workspaces: LayoutWorkspaces
  /** 对比品种与退出时恢复的主轴刻度。当前刻度始终保存在工作区 axes。 */
  readonly comparison?: {
    readonly specs: ReadonlyArray<SymbolSpec>
    readonly previousScale: AxisScaleConfig
  }
  /** 图表级设置白名单子集；省略表示沿用当前设置。 */
  readonly settings?: Partial<ChartSettings>
  /** 已确认的用户绘图；导出始终携带，省略或空数组表示没有绘图。 */
  readonly drawings?: ReadonlyArray<DrawingObject>
  /** 系统对象（K 线等）的显隐与顺序；旧文档省略时使用默认值。 */
  readonly systemObjects?: SystemObjectSnapshot
  /** 布局级指标收藏，跨数据视图共享；旧文档省略时恢复为空。 */
  readonly favoriteIndicatorIds?: ReadonlyArray<string>
  /** 按 品种+周期+复权+数据视图 键的可恢复视口位置；省略表示不携带。 */
  readonly viewport?: Readonly<Record<string, SeriesViewportSnapshot>>
  /** 绘图工具栏耐久状态。 */
  readonly interaction: LayoutInteractionConfig
}

/** 具名归档在文档上附加身份；运行时状态仍由 Kernel 管理。 */
export interface NamedLayoutDocument extends LayoutDocument {
  readonly id: string
  readonly name: string
}

/** 布局列表项：只暴露名称、身份与是否可删除，不复制文档业务状态。 */
export interface LayoutSummary {
  readonly id: string
  readonly name: string
  /** 默认布局与当前活动布局不可删除。 */
  readonly deletable: boolean
}

/** 布局归档的持久化形状；由 LayoutManager 写入 IndexedDB。 */
export interface LayoutArchive {
  readonly documents: Readonly<Record<string, NamedLayoutDocument>>
  readonly activeId: string
  readonly autoSave: boolean
}

/** 控制器与 UI 消费的布局管理入口。 */
export interface LayoutApi {
  readonly layouts: import('../../foundation/reactivity/signal.js').ReadonlySignal<
    ReadonlyArray<LayoutSummary>
  >
  readonly activeLayoutId: import('../../foundation/reactivity/signal.js').ReadonlySignal<string>
  exportLayout(): LayoutDocument
  readonly layoutAutoSave: import('../../foundation/reactivity/signal.js').ReadonlySignal<boolean>
  readonly layoutDirty: import('../../foundation/reactivity/signal.js').ReadonlySignal<boolean>
  readonly layoutSaveError: import('../../foundation/reactivity/signal.js').ReadonlySignal<
    string | null
  >
  createLayout(input: { name: string }): Promise<string>
  setLayoutAutoSave(input: { enabled: boolean }): Promise<void>
  /** 立即原子恢复配置，再加载指标内容；内容加载不改变 pane 布局。 */
  applyLayout(document: LayoutDocument): Promise<void>
  listLayouts(): Promise<ReadonlyArray<LayoutSummary>>
  saveLayout(input: { name: string; id?: string }): Promise<string>
  switchLayout(input: { id: string }): Promise<void>
  renameLayout(input: { id: string; name: string }): Promise<void>
  duplicateLayout(input: { id: string; name: string }): Promise<string>
  deleteLayout(input: { id: string }): Promise<void>
}
