/**
 * 图表布局文档契约。
 *
 * @remarks
 * 把此前分散在 engine/state 各模块的持久化快照类型（视图工作区、各 Pane 价格轴模式、
 * 可恢复视口位置）集中为一份版本化文档；序列化、存储与恢复实现位于同模块 impl/。
 * 本文件只描述文档形状，不依赖同模块 impl/。
 */

import type { SymbolSpec } from '@/data/symbolSpec.js'
import type { ChartSettings } from '../../foundation/config/chartSettings.js'
import type { PriceAxisRangeMode } from '../../foundation/config/priceAxisRangeMode.js'
import type { ChartWorkspaceId } from '../../foundation/types/chartView.js'
import type { ScaleType } from '../../foundation/types/scaleType.js'
import type { DrawingObject } from '../drawing/index.js'
import type { PriceRange } from '../scale/index.js'
import type { IndicatorInstanceConfig } from '../state/indicatorState.js'
import type { SystemObjectSnapshot } from '../state/systemObjectState.js'
import type { SeriesViewportSnapshot } from '../viewport/viewMemory/index.js'

/** 第 7 版把 Fib 档位标签改成索引身份并补齐档位显示参数。 */
export const LAYOUT_DOCUMENT_VERSION = 8
export const LEGACY_LAYOUT_DOCUMENT_VERSION = 5

/** 行情目录元数据不进入布局，代码仅供旧目录接口查询和离线显示。 */
export interface LayoutSymbolSelection extends Omit<SymbolSpec, 'instrument'> {
  readonly source: string
  readonly instrumentId: string
  readonly symbol: string
}

/** 单个数据视图可恢复的横向位置：锚点时间 + 相对偏移 + 缩放等级。 */
/** 单个视图可恢复的横向位置：锚点时间 + 锚点槽位偏移（以槽位计）+ 缩放等级。 */

/** 单个视图工作区中需要跨会话恢复的用户配置。 */
export interface LayoutPaneConfig {
  readonly id: string
  readonly ratio: number
  readonly visible?: boolean
  readonly minHeightPx?: number
}

export interface LayoutWorkspace {
  readonly instances: ReadonlyArray<IndicatorInstanceConfig>
  /** 顺序、可见性和高度权重的唯一来源，与指标实现是否就绪无关。 */
  readonly paneSpecs: ReadonlyArray<LayoutPaneConfig>
  readonly paneScaleTypes: Readonly<Record<string, ScaleType>>
}

/** K 线与分时工作区的完整可恢复快照。 */
export type LayoutWorkspaces = Readonly<Record<ChartWorkspaceId, LayoutWorkspace>>

/** paneId → 范围模式（全并 / 仅 K 线 / 固定占比 / 手动）。 */
export type LayoutPanePriceAxisModes = Readonly<Record<string, PriceAxisRangeMode>>

/**
 * 图表布局文档：界面上用户可控配置的唯一持久化载体。
 *
 * @remarks
 * 应用级/设备级偏好（渲染后端、缓存上限、调试开关、自选列表、Agent 设置）不属于本
 * 文档，由各自存储管理；行情数据与运行时交互态同样不入文档。
 */
export interface LayoutDocument {
  readonly version: typeof LAYOUT_DOCUMENT_VERSION
  /** 布局的主品种选择，省略时沿用当前选择。 */
  readonly currentSymbol?: LayoutSymbolSelection | null
  /** 无法转换的旧选择，保留到用户明确选择另一个品种。 */
  readonly unreadableSymbol?: unknown
  /** 各视图工作区的用户指标与 pane 布局。 */
  readonly workspaces: LayoutWorkspaces
  /** 各轴的自动口径 / 手动模式。 */
  readonly panePriceAxisModes: LayoutPanePriceAxisModes
  /** 手动模式的显示范围，与模式一起保存和恢复；自动口径不写入。 */
  readonly panePriceAxisRanges?: Readonly<Record<string, PriceRange>>
  /** 对象轴显式配置的百分比基准，按 axisId 存档。 */
  readonly axisBaseValues?: Readonly<Record<string, number>>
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
