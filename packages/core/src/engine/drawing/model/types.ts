/**
 * 绘图文档 / 命令层的对外契约与依赖接口。
 *
 * 这里只声明模型层的输入输出类型与外部依赖形状，实现位于 model/impl/；
 * 调用方依赖本文件，不反向依赖 impl/。
 */

import type {
  DrawingLabels,
  DrawingLabelsPatch,
  DrawingTextInput,
  DrawingTimeframeVisibility,
} from '@363045841yyt/klinechart-plot-contracts'
import type { DrawingStyle } from '@/foundation/plugin/index.js'
import type { SettingsPatch, SettingsReading } from '@/foundation/settings/index.js'
import type { DrawingStateModule } from '../../state/drawingState.js'
import type { DrawingHistoryDocumentPort } from '../history/types.js'
import type {
  DrawingKind,
  DrawingObject,
  DrawingWorkspaceId,
  PersistedDrawingAnchor,
} from '../types.js'

/**
 * 外部命令按图元需要提供价格和（可选）时间。
 *
 * 时间只有绝对毫秒一种写法：交易日到时间戳的换算在命令入口完成，
 * 文档不再接受日期或第二套时间表示。
 */
export type DrawingAnchorCommandInput =
  | {
      /** 精确时间锚点；垂直线也用它，只取时间轴。 */
      readonly timestamp: number
      readonly price?: number
    }
  | {
      /** 水平图元只使用价格坐标。 */
      readonly timestamp?: never
      readonly price: number
    }

/** 创建已确认图元所需的声明式输入。 */
export interface CreateDrawingInput {
  readonly kind: DrawingKind
  readonly paneId: string
  readonly anchors: ReadonlyArray<DrawingAnchorCommandInput>
  /** 完整样式；颜色等取值由调用方（工具或脚本 API）在上游决定。 */
  readonly style: DrawingStyle
  readonly params?: Readonly<Record<string, unknown>>
  readonly labels?: DrawingLabels
  readonly text?: DrawingTextInput
  readonly visible?: boolean
  readonly locked?: boolean
  readonly zIndex?: number
  /** 周期可见性规则；缺省表示所有周期可见。 */
  readonly timeframeVisibility?: DrawingTimeframeVisibility
}

/** 绘图可见性与归属的作用域；渲染、命中、查询与价格范围共用同一份判断。 */
export interface DrawingScope {
  readonly workspaceId: DrawingWorkspaceId
  readonly symbolKey?: string | undefined
  readonly period: string
}

/** 指定 Pane 的绘图作用域；渲染、命中与价格范围使用。 */
export interface PaneDrawingScope extends DrawingScope {
  readonly paneId: string
}

/**
 * 更新已确认图元的声明式 patch。
 *
 * undefined 表示保持原值；标签按目标合并（省略保持，null 删除），文字按字段合并；
 * 所有字段在同一领域边界校验，调用方不自行合并或预解析。
 */
export interface UpdateDrawingPatch {
  readonly anchors?: ReadonlyArray<DrawingAnchorCommandInput> | undefined
  readonly style?: Partial<DrawingStyle> | undefined
  readonly params?: Readonly<Record<string, unknown>> | undefined
  readonly labels?: DrawingLabelsPatch | undefined
  readonly text?: DrawingTextInput | undefined
  readonly visible?: boolean | undefined
  readonly timeframeVisibility?: DrawingTimeframeVisibility | undefined
  readonly locked?: boolean | undefined
  readonly zIndex?: number | undefined
}

/** DrawingStyle 的字段名；由公共契约统一拥有。 */
export type { DrawingStyleKey } from '@363045841yyt/klinechart-plot-contracts'

/** 绘图文档只依赖稳定领域值，不依赖当前周期的行情索引。 */
export interface DrawingDocumentDependencies {
  readonly drawingState: DrawingStateModule
  readonly hasPaneId: (paneId: string) => boolean
  readonly getWorkspaceId: () => DrawingWorkspaceId
  readonly getSymbolKey: () => string | undefined
}

/** 克隆一个图元所需的源快照与目标锚点；源快照可以已不在文档中。 */
export interface DrawingDuplicatePlacement {
  readonly source: DrawingObject
  readonly anchors: ReadonlyArray<PersistedDrawingAnchor>
}

/**
 * 命令层所需的文档写能力；由 `DrawingDocument` 实现。
 * 契约层只声明命令实际调用的方法，不反向依赖 impl/。
 */
export interface DrawingCommandsDocumentPort extends DrawingHistoryDocumentPort {
  createDrawing(input: CreateDrawingInput): DrawingObject
  /** 按源快照克隆整组图元；源快照不要求仍在文档中。 */
  duplicateDrawings(
    placements: ReadonlyArray<DrawingDuplicatePlacement>,
  ): ReadonlyArray<DrawingObject>
  updateDrawing(drawing: DrawingObject): DrawingObject | null
  updateDrawingFromInput(id: string, patch: UpdateDrawingPatch): DrawingObject | null
  commitDrawingDrag(
    id: string,
    anchors: ReadonlyArray<PersistedDrawingAnchor>,
  ): DrawingObject | null
  commitDrawingDrags(
    updates: ReadonlyArray<{ id: string; anchors: ReadonlyArray<PersistedDrawingAnchor> }>,
  ): ReadonlyArray<DrawingObject>
  /** 读取一批图元的设置声明、当前值与混合字段。 */
  readSettings(ids: ReadonlyArray<string>): SettingsReading
  /** 原子应用一份设置 patch；路径必须属于这批图元共有的设置声明。 */
  applySettings(ids: ReadonlyArray<string>, patch: SettingsPatch): ReadonlyArray<DrawingObject>
  /** 当前标的的图元；命令决定排序时与文档使用同一口径。 */
  listCurrentDrawings(): ReadonlyArray<DrawingObject>
  reorderDrawings(paneId: string, orderedIds: ReadonlyArray<string>): boolean
  removeDrawing(id: string): boolean
  removeBatch(ids: ReadonlyArray<string>): boolean
  clearDrawings(): void
  replaceDrawings(drawings: ReadonlyArray<DrawingObject>): void
}

/** 绘图命令运行所需的领域文档和渲染失效能力。 */
export interface DrawingCommandsDependencies {
  readonly document: DrawingCommandsDocumentPort
  readonly requestDraw: () => void
}
