/**
 * interaction 子模块对外契约：工具 ID、拖拽策略与命中结果类型。
 *
 * 仅存放跨子模块引用或被 barrel 公开的类型；交互实现细节留在 impl/。
 * 本文件不得 import 同子模块 impl/。
 */

import type { Point } from '@/foundation/geometry/types.js'
import type { DrawingLabelPosition } from '@/foundation/plugin/types.js'
import type { DrawingDragCursor } from '../handles/types.js'
import type { ActiveMagnetMode, MagnetMode } from '../magnet/types.js'
import type { DrawingToolbarGroupId } from '../model/impl/drawingToolbar.js'
import type { DrawingKind, DrawingLabelTarget, DrawingObject } from '../types.js'

/**
 * 绘图工具 ID：可放置的图元种类，外加两个交互模式。
 *
 * 工具 ID 直接等于 `DrawingKind`，工具栏、预览与 Agent 不再维护第二份映射；
 * `cursor` / `box-select` 没有图元种类，也不产生锚点。
 */
export type DrawingToolId = DrawingKind | 'cursor' | 'box-select'

/** 选择/交互模式的绘图工具 ID，也是未指定工具时的默认值。 */
export const CURSOR_DRAWING_TOOL_ID = 'cursor' as const

/** 框选模式的绘图工具 ID。 */
export const BOX_SELECT_DRAWING_TOOL_ID = 'box-select' as const

/** 绘图工具栏的耐久状态；唯一可写载体在 Kernel。 */
export interface DrawingToolbarSnapshot {
  readonly tool: DrawingToolId
  /** 非当前分组上次使用的工具；当前组由 tool 表达。 */
  readonly groupMemory: Readonly<Partial<Record<DrawingToolbarGroupId, DrawingToolId>>>
  readonly magnetMode: MagnetMode
  /** 只有磁吸关闭时才存在。 */
  readonly resumeMagnetMode?: ActiveMagnetMode
  readonly continuousDrawing: boolean
  readonly globalDrawingLock: boolean
}

/** 新图表/新布局的工具栏默认值；不复制当前会话。 */
export const DEFAULT_DRAWING_TOOLBAR: DrawingToolbarSnapshot = Object.freeze({
  tool: CURSOR_DRAWING_TOOL_ID,
  groupMemory: Object.freeze({}),
  magnetMode: 'off',
  continuousDrawing: false,
  globalDrawingLock: false,
})

/** 锚点跟随位移的分量系数：1 同向、-1 反向、0 不跟随，缺省为 1。 */
export interface DragFollow {
  /** 时间轴（屏幕 X）位移系数。 */
  readonly time?: 1 | 0 | -1
  /** 价格轴（屏幕 Y）位移系数。 */
  readonly price?: 1 | 0 | -1
}

/** 一次锚点拖拽中要移动的锚点及其位移系数；follow 缺省表示两个分量都同向跟随。 */
export interface MovingAnchor {
  /** 移动的锚点下标。 */
  readonly index: number
  /** 各分量接受的位移系数。 */
  readonly follow?: DragFollow
}

/** 框选状态使用 Pane 内逻辑像素，不进入 kernel 或持久化图元。 */
export type DrawingSelectionMarquee = {
  paneId: string
  start: Point
  end: Point
}

/** 磁吸命中点：Pane 内逻辑像素，只用于渲染高亮，不写回文档。 */
export type DrawingSnapIndicator = {
  paneId: string
  x: number
  y: number
}

/** 命中的拖拽目标：锚点、线段中点手柄，或图元主体（整体拖拽）。命中与拖拽会话共用。 */
export type DrawingDragTarget =
  | { readonly type: 'anchor'; readonly index: number }
  | { readonly type: 'line-handle'; readonly lineIndex: number }
  | { readonly type: 'all' }

/** 选中图元上的可点控件；`rect` 是 Pane 局部像素。 */
export interface DrawingControlTarget {
  readonly drawingId: string
  readonly controlId: string
  readonly rect: {
    readonly x: number
    readonly y: number
    readonly width: number
    readonly height: number
  }
}

/** 命中检测结果：命中的图元、拖拽目标，以及该目标在拖动时使用的光标。 */
export interface HitResult {
  readonly drawing: DrawingObject
  readonly target: DrawingDragTarget
  /** 光标在命中处就确定，宿主直接透传，不再按目标类型二次推导。 */
  readonly cursor: DrawingDragCursor
  /** 命中来自填充背景：按下不消费指针，交还图表平移。 */
  readonly isBackground: boolean
}

/** 线段/填充标签热点，携带与绘制完全一致的锚点、旋转、对齐、基线与字号。 */
export interface LineLabelTarget {
  readonly drawingId: string
  readonly target: DrawingLabelTarget
  readonly x: number
  readonly y: number
  /** 文字沿线段方向的可读旋转角（弧度）。 */
  readonly rotation: number
  readonly text: string
  readonly position: DrawingLabelPosition
  /** 绘制时的水平对齐。 */
  readonly align: CanvasTextAlign
  /** 绘制时的基线，决定锚点贴文本块的哪一边。 */
  readonly baseline: CanvasTextBaseline
  /** 绘制时的字号（px）。 */
  readonly fontSize: number
}
