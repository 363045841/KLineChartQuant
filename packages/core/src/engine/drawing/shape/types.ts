/**
 * 用户绘图形状契约：每个 kind 一个 DrawingType，锚点、参数、样式、几何、命中与手柄
 * 都由它自己声明。
 *
 * 分层边界：
 * - 形状层只做「kind 的领域定义」，不接触 Canvas、Vue、文档历史或当前工具；
 * - 几何输出是声明式的 ShapeGeometry，渲染、命中与手柄都消费同一份结果；
 * - 投影只提供单轴坐标，形状不再伪造锚点或读取视口全局状态。
 */

import type {
  DrawingLabelTarget,
  DrawingStyle,
  DrawingStyleKey,
  LineExtend,
} from '@363045841yyt/klinechart-plot-contracts'
import type { Point } from '@/foundation/geometry/index.js'
import type { KLineData } from '@/foundation/types/price.js'
import type { DrawingLine, PriceSpace } from '../geometry/types.js'
import type { MovingAnchor } from '../interaction/types.js'
import type {
  DrawingHorizontalExtent,
  DrawingKind,
  DrawingLabels,
  PersistedDrawingAnchor,
  ResolvedDrawingAnchor,
  ResolvedDrawingObject,
} from '../types.js'

/** 绘图工具分组；工具栏只按分组展示，不在 UI 维护第二份工具清单。 */
export type DrawingGroupId =
  | 'lines'
  | 'channels'
  | 'annotations'
  | 'measure'
  | 'shapes'
  | 'fibonacci'
  | 'gann'
  | 'patterns'
  | 'elliott'
  | 'harmonics'

/** DrawingStyle 的字段名；由公共契约统一拥有。 */
export type { DrawingStyleKey } from '@363045841yyt/klinechart-plot-contracts'

/** 一个锚点可自由移动的轴；x = 时间，y = 价格。 */
export type AnchorFree = 'both' | 'x' | 'y'

/** 持久锚点的坐标语义：点锚点、水平锚点或垂直锚点。 */
export type AnchorStorage = 'point' | 'horizontal' | 'vertical'

/** 形状的锚点槽位：角色、自由轴、存储语义与共享坐标声明。 */
export interface AnchorSlot {
  readonly role: string
  readonly free: AnchorFree
  readonly storage: AnchorStorage
  /**
   * 该槽位不拥有这些轴，跟随同 spec 内另一个 role 的坐标。
   *
   * 普通写入以源槽位为准；拖拽从属槽位时反向写回源槽位，
   * 由锚点同步统一执行，形状本身不复制坐标。
   */
  readonly sharedWith?: {
    readonly time?: string
    readonly price?: string
  }
}

/**
 * 锚点契约：用户需要点击的输入槽位、最终持久化的槽位，以及两者的补齐规则。
 *
 * `inputs.length` 就是交互层需要的点击次数；`slots.length` 是文档里的锚点数。
 * 两者分开表达后，矩形「两个输入、四个持久」与形态「五个输入、五个持久」共用同一套流程。
 */
export interface AnchorSpec {
  readonly inputs: readonly AnchorSlot[]
  readonly slots: readonly AnchorSlot[]
  /** 把合法的输入锚点补齐为全部持久锚点；输入数量不符时由调用方拒绝。 */
  materialize(
    inputs: readonly PersistedDrawingAnchor[],
    createAnchorId: () => string,
  ): PersistedDrawingAnchor[]
}

/** 设置面板可渲染的参数控件声明；参数语义归形状层，控件实现归 UI 层。 */
export type ParamField =
  | {
      readonly key: string
      readonly label: string
      readonly kind: 'levelList'
      /** 比例是否可编辑；按 ratio 作为标签身份的 Fib 档位为 false。 */
      readonly ratioEditable: boolean
    }
  | {
      readonly key: string
      readonly label: string
      readonly kind: 'number'
      readonly min?: number
      readonly max?: number
      readonly step?: number
    }
  | {
      readonly key: string
      readonly label: string
      readonly kind: 'boolean'
    }

/** 形状层内部的类型化参数 codec：默认值、严格解析与可编辑字段同源。 */
export interface TypedParamsCodec<TParams extends Record<string, unknown>> {
  defaults(): Readonly<TParams>
  /** 校验并返回完整参数；非法输入必须抛错，不做静默兜底。 */
  parse(raw: Readonly<Record<string, unknown>>): TParams
  /** 导入边界使用的历史参数迁移；未声明历史形状时不存在迁移入口。 */
  migrate?(raw: Readonly<Record<string, unknown>>): TParams
  fields(): readonly ParamField[]
}

/** 文档层消费的非泛型参数 codec，避免把每个 kind 的参数类型塞进公共联合。 */
export interface ParamsCodec {
  defaults(): Readonly<Record<string, unknown>>
  parse(raw: Readonly<Record<string, unknown>>): Record<string, unknown>
  /** 导入边界使用：把历史参数迁移为当前形状；普通读写必须用 parse。 */
  migrate(raw: Readonly<Record<string, unknown>>): Record<string, unknown>
  fields(): readonly ParamField[]
}

/** 每个 kind 的默认样式与用户可编辑字段。 */
export interface StyleSpec {
  defaults(): DrawingStyle
  editable(): readonly DrawingStyleKey[]
}

/** 形状计算只需要的最小帧投影；各轴独立解析，缺失轴由形状自己决定是否使用。 */
export interface DrawingProjection {
  readonly seriesData: readonly KLineData[]
  /** Pane 内绘图区宽度（逻辑像素）。 */
  readonly plotWidth: number
  /** Pane 高度（逻辑像素）。 */
  readonly paneHeight: number
  /** 视口滚动偏移（逻辑像素）；矩形等延展形状的裁剪基准。 */
  readonly scrollLeft: number
  /** 当前 Pane 的价格运算空间；档位插值按它换算。 */
  readonly space: PriceSpace
  /** 逻辑索引 → Pane 内 X。 */
  xOf(index: number): number
  /** 价格 → Pane 内 Y。 */
  yOf(price: number): number
}

/** 形状自定义的屏幕手柄；回归通道用它把端点放到拟合线上。 */
export interface ShapeHandle {
  readonly point: Point
  readonly anchorIndex: number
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
  /** 逐元素样式覆盖；未声明的字段继续继承图元样式。 */
  readonly style?: Partial<DrawingStyle>
}

/** 区域角色：可见填充参与绘制，hit 只参与命中，不改变视觉。 */
export type ShapeAreaRole = 'fill' | 'hit'

/** 一块屏幕多边形；填充与仅命中区域共用同一种几何。 */
export interface ShapeArea {
  readonly points: Point[]
  readonly role: ShapeAreaRole
  readonly labelTarget?: DrawingLabelTarget
  readonly style?: Partial<DrawingStyle>
}

/** 一条轮廓路径；开放轮廓承担弧线/曲线的描边与文字。 */
export interface ShapeOutline {
  readonly points: Point[]
  readonly closed: boolean
  readonly labelTarget?: DrawingLabelTarget
  readonly style?: Partial<DrawingStyle>
}

/** 独立文字；文字内容在形状层生成，颜色与字号可按元素覆盖。 */
export interface ShapeText {
  readonly value: string
  readonly point: Point
  readonly align?: 'left' | 'center' | 'right'
  readonly baseline?: 'top' | 'middle' | 'bottom'
  readonly style?: Partial<DrawingStyle>
}

/** 一支箭头；与 line 分开，因为渲染器需要实心箭头头部。 */
export interface ShapeArrow {
  readonly start: Point
  readonly end: Point
  readonly labelTarget?: DrawingLabelTarget
  readonly style?: Partial<DrawingStyle>
}

/** 一个图元在当前帧的完整屏幕几何。 */
export interface ShapeGeometry {
  readonly segments?: readonly ShapeSegment[]
  readonly areas?: readonly ShapeArea[]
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

/** 形状的完整定义：元信息、锚点、参数、样式与几何行为。 */
export interface DrawingType {
  readonly kind: DrawingKind
  readonly label: string
  readonly group: DrawingGroupId
  readonly agentExposed: boolean
  readonly axisLabels: 'both' | 'price' | 'time'
  readonly defaultExtend?: LineExtend
  /** 整组拖拽是否钳制在已有数据右边界。 */
  readonly clampBodyToDataEnd?: boolean
  /** 锚点拖拽是否限制在已有数据的右边界。 */
  readonly clampAnchorToDataEnd?: boolean

  /** 输入锚点、持久锚点与物化规则。 */
  anchorSpec(): AnchorSpec
  /** 类型化参数的默认值、严格解析与可编辑声明。 */
  readonly params: ParamsCodec
  /** 默认样式与用户可编辑字段。 */
  styleSpec(): StyleSpec
  /** 该图元可编辑的标签目标。 */
  labelTargets(params: Readonly<Record<string, unknown>>): readonly DrawingLabelTarget[]
  /** 新图元自带的标签（文本工具需要一段可见文字）。 */
  defaultLabels(): DrawingLabels | undefined
  /** 水平可见范围，帧投影据此裁掉视口外图元。 */
  extent(drawing: ResolvedDrawingObject): DrawingHorizontalExtent
  /** 当前帧的屏幕几何；无法解析时返回 null。 */
  geometry(drawing: ResolvedDrawingObject, projection: DrawingProjection): ShapeGeometry | null

  /** 放置完成或拖拽锚点后重新施加跨锚点约束（例如弧顶固定在弦中点）。 */
  constrain?(anchors: PersistedDrawingAnchor[]): void
  /** 锚点拖拽后的按把手约束；index 是被拖拽的持久锚点下标。 */
  constrainAnchorDrag?(index: number, anchors: PersistedDrawingAnchor[]): void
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
}
