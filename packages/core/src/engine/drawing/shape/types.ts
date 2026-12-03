/**
 * 用户绘图形状契约：每个 kind 一个 DrawingType，几何、命中、手柄与锚点约束都由它自己声明。
 *
 * 渲染层只消费 ShapeGeometry 转换出的公共 primitive；命中与手柄也读同一份几何，
 * 不再维护按 kind 分派的绘制表、命中分支与手柄表。
 */

import type { DrawingLabelTarget, LineExtend } from '@363045841yyt/klinechart-plot-contracts'
import type { Point } from '@/foundation/geometry/index.js'
import type { KLineData } from '@/foundation/types/price.js'
import type { DrawingLine } from '../geometry/types.js'
import type { MovingAnchor } from '../interaction/types.js'
import type {
  DrawingHorizontalExtent,
  DrawingKind,
  DrawingLabels,
  PersistedDrawingAnchor,
  ResolvedDrawingAnchor,
  ResolvedDrawingObject,
} from '../types.js'

/** 一个锚点可自由移动的轴；x = 时间，y = 价格。 */
export type AnchorFree = 'both' | 'x' | 'y'

/** 持久锚点的坐标语义：点锚点、水平锚点或垂直锚点。 */
export type AnchorStorage = 'point' | 'horizontal' | 'vertical'

/** 形状的锚点声明：输入锚点数 + 每个持久锚点的角色、自由轴与存储语义。 */
export interface AnchorSlot {
  readonly role: string
  readonly free: AnchorFree
  readonly storage: AnchorStorage
}

/** 锚点 schema：输入数量与持久锚点槽位。 */
export interface AnchorSchema {
  /** 创建时用户点击的锚点数。 */
  readonly input: 1 | 2 | 3
  /** 持久锚点槽位；长度即持久锚点数。 */
  readonly slots: readonly AnchorSlot[]
}

/** 形状自定义的屏幕手柄；回归通道用它把端点放到拟合线上。 */
export interface ShapeHandle {
  readonly point: Point
  readonly anchorIndex: number
}

/** 形状计算只需要的最小帧上下文；帧投影与命中各自提供同一形状的字段。 */
export interface ShapeContext {
  readonly pane: { readonly height: number }
  readonly viewport: {
    readonly scrollLeft: number
    readonly plotWidth: number
    readonly plotHeight: number
  }
  readonly seriesData: readonly KLineData[]
  toScreen(anchor: ResolvedDrawingAnchor): Point
}

/** 一条屏幕线段；extend 由线段渲染器负责裁剪，命中侧按同一语义延长。 */
export interface ShapeSegment {
  readonly a: Point
  readonly b: Point
  readonly labelTarget?: DrawingLabelTarget
  readonly extend?: LineExtend
  readonly dashed?: boolean
  /** 线段自带的读数，例如信息线的价差摘要。 */
  readonly text?: string
  readonly textBaseline?: 'bottom' | 'middle'
}

/** 一块填充多边形；inside 文字挂在填充上。 */
export interface ShapeFill {
  readonly points: Point[]
  readonly labelTarget?: DrawingLabelTarget
}

/** 一条轮廓路径；开放轮廓承担弧线/曲线的描边与文字。 */
export interface ShapeOutline {
  readonly points: Point[]
  readonly closed: boolean
  readonly labelTarget?: DrawingLabelTarget
}

/** 独立文字（文本工具）；文字内容已经按标签/脚本文案解析完成。 */
export interface ShapeText {
  readonly value: string
  readonly point: Point
  readonly align?: 'left' | 'center' | 'right'
  readonly baseline?: 'top' | 'middle' | 'bottom'
  readonly rotation?: number
}

/** 一支箭头；与 line 分开，因为渲染器需要实心箭头头部。 */
export interface ShapeArrow {
  readonly start: Point
  readonly end: Point
  readonly labelTarget?: DrawingLabelTarget
}

/** 一个图元在当前帧的完整屏幕几何。 */
export interface ShapeGeometry {
  readonly segments?: readonly ShapeSegment[]
  readonly fills?: readonly ShapeFill[]
  readonly outlines?: readonly ShapeOutline[]
  readonly arrows?: readonly ShapeArrow[]
  readonly texts?: readonly ShapeText[]
  readonly extent?: DrawingHorizontalExtent
  readonly computedAnchors?: readonly ResolvedDrawingAnchor[]
  /** 形状自定义手柄；缺省由锚点 + 槽位投影。 */
  readonly handles?: readonly ShapeHandle[]
  /** 形状参与自动价格范围的实际区间；缺省按锚点价格。 */
  readonly priceRange?: { readonly min: number; readonly max: number }
}

/** 形状的元信息与行为；内置形状在 builtins.ts 中实现。 */
export interface DrawingType {
  readonly kind: DrawingKind
  readonly label: string
  readonly group: string
  readonly filled: boolean
  readonly agentExposed: boolean
  readonly placement: 'click' | 'drag'
  readonly axisLabels: 'both' | 'price' | 'time'
  readonly defaultExtend?: LineExtend

  /** 锚点声明：输入数量与每个持久锚点的自由轴/存储语义。 */
  anchorSchema(): AnchorSchema
  /** 该图元可编辑的标签目标。 */
  labelTargets(params: Readonly<Record<string, unknown>>): readonly DrawingLabelTarget[]
  /** 新图元的缺省参数。 */
  defaultParams(): Readonly<Record<string, unknown>>
  /** 新图元自带的标签（文本工具需要一段可见文字）。 */
  defaultLabels(): DrawingLabels | undefined
  /** 把输入锚点补齐为持久锚点。 */
  materialize(
    anchors: ReadonlyArray<PersistedDrawingAnchor>,
    createAnchorId: () => string,
  ): PersistedDrawingAnchor[]
  /** 水平可见范围，帧投影据此裁掉视口外图元。 */
  extent(drawing: ResolvedDrawingObject): DrawingHorizontalExtent
  /** 当前帧的屏幕几何；无法解析时返回 null。 */
  geometry(drawing: ResolvedDrawingObject, context: ShapeContext): ShapeGeometry | null

  /** 放置完成或拖拽锚点后重新施加跨锚点约束（例如弧顶固定在弦中点）。 */
  constrain?(anchors: PersistedDrawingAnchor[]): void
  /** 拖动某个锚点时一起移动的锚点。 */
  dragFollowers?(index: number): readonly MovingAnchor[]
  /** 整组平移时各锚点的位移规则。 */
  translateBody?(
    anchors: readonly PersistedDrawingAnchor[],
    dt: number,
    dp: number,
    originals: readonly PersistedDrawingAnchor[],
  ): PersistedDrawingAnchor[]
  /** 开启中点手柄的线；下标即手柄身份。 */
  lineHandles?(): readonly DrawingLine[]
  /** 整组拖拽是否钳制在已有数据右边界（回归通道）。 */
  readonly clampBodyToDataEnd?: boolean
  /** 锚点拖拽是否限制在已有数据的右边界。 */
  readonly clampAnchorToDataEnd?: boolean
}
