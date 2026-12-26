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
  DrawingLabelTargetSpec,
  DrawingStyle,
  DrawingText,
  LineExtend,
} from '@363045841yyt/klinechart-plot-contracts'
import type { Point } from '@/foundation/geometry/index.js'
import type { SettingField, SettingsPreset, SettingsSchema } from '@/foundation/settings/index.js'
import type { StyleSpec } from './style.js'

export type { StyleFieldSpec, StyleSpec } from './style.js'

import type { KLineData } from '@/foundation/types/price.js'
import type { DrawingDataFrame, DrawingDataProjection, DrawingSeriesQuery } from '../data/types.js'
import type { DrawingLine, DrawingTextMeasure } from '../geometry/types.js'
import type { MovingAnchor } from '../interaction/types.js'
import type {
  DrawingHorizontalExtent,
  DrawingKind,
  PersistedDrawingAnchor,
  ResolvedDrawingAnchor,
  ResolvedDrawingObject,
} from '../types.js'

/** 绘图工具分组；工具栏只按分组展示，不在 UI 维护第二份工具清单。 */
export type DrawingGroupId =
  | 'lines'
  | 'channels'
  | 'arrows'
  | 'pitchforks'
  | 'annotations'
  | 'measure'
  | 'shapes'
  | 'fibonacci'
  | 'gann'
  | 'patterns'
  | 'elliott'
  | 'harmonics'
  | 'priceaction'
  | 'geometry'
  | 'stamps'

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

/** 形状层内部的类型化参数 codec：默认值、持久化解析、输入解析与可编辑字段同源。 */
export interface TypedParamsCodec<TParams extends Record<string, unknown>> {
  defaults(): Readonly<TParams>
  /** 持久化/内部已信任数据的归一化：补齐默认值，忽略未知字段以兼容旧/新文档。 */
  parse(raw: Readonly<Record<string, unknown>>): TParams
  /** 外部命令输入的严格解析：除字段值外还拒绝未知嵌套字段；缺省回落到 `parse`。 */
  parseInput?(raw: Readonly<Record<string, unknown>>): TParams
  /** 导入边界使用的历史参数迁移；未声明历史形状时不存在迁移入口。 */
  migrate?(raw: Readonly<Record<string, unknown>>): TParams
  /** 参数的可编辑字段；path 已带 `params.` 前缀，由形状层统一拼装。 */
  fields(): readonly SettingField[]
}

/** 形状计算只需要的最小帧投影；各轴独立解析，缺失轴由形状自己决定是否使用。 */
export interface DrawingProjection {
  readonly seriesData: readonly KLineData[]
  /** Pane 内绘图区宽度（逻辑像素）。 */
  readonly plotWidth: number
  /** Pane 高度（逻辑像素）。 */
  readonly paneHeight: number
  /** 文字宽度度量；布局、命中与绘制共用帧快照的同一份实现。 */
  readonly measureText: DrawingTextMeasure
  /** 视口滚动偏移（逻辑像素）；矩形等延展形状的裁剪基准。 */
  readonly scrollLeft: number
  /** 当前轴是否为实际生效的对数轴；仅用于“按轴可选”的参数门控。 */
  readonly isLogAxis: boolean
  /** 逻辑索引 → Pane 内 X。 */
  xOf(index: number): number
  /** 价格 → Pane 内 Y。 */
  yOf(price: number): number
  /**
   * 时间戳 → 显示文本。
   *
   * 实现与时间轴标签同源：使用图表显示时区的 formatter，日线以下补齐时分，
   * 日线及以上保留纯日期。形状层不构造 Intl，也不写死时区。
   */
  formatTime(timestamp: number): string
  /** 绘制路径的数据输入；命中路径不提供，形状只输出锚点几何。 */
  readonly data?: DrawingDataProjection
  /** 当前图元是否被选中；选中态专属控件（例如周期 chip）据此出现。 */
  readonly selected?: boolean
  /** 该投影是放置预览；形状不得读取数据或绘制完整内容。 */
  readonly preview?: boolean
}

/** 形状在选中态暴露的屏幕控件区域；命中和宿主菜单共用这一份矩形。 */
export interface ShapeControlRegion {
  readonly id: string
  readonly rect: {
    readonly x: number
    readonly y: number
    readonly width: number
    readonly height: number
  }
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

/**
 * 填充在指针命中中的类别：与是否绘制无关，由图元类型声明一次。
 *
 * - body：填充就是图元本体，指针落在填充内即命中；
 * - background：纯背景，指针按下穿透交给图表平移；
 * - background-drag：背景，但图元被选中后填充升格为本体，可从填充拖动。
 */
export type DrawingFillHit = 'body' | 'background' | 'background-drag'

/** 一块屏幕填充多边形；命中类别由 `DrawingType.fillHit` 统一声明。 */
export interface ShapeArea {
  readonly points: Point[]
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

/** 一个图元在当前帧的完整屏幕几何。 */
export interface ShapeGeometry {
  readonly segments?: readonly ShapeSegment[]
  readonly areas?: readonly ShapeArea[]
  readonly outlines?: readonly ShapeOutline[]
  readonly texts?: readonly ShapeText[]
  /**
   * 仅选中态与创建预览显示的读数文字。
   *
   * 形状按 `projection.selected || projection.preview` 决定是否产出，渲染侧转成图元；
   * 命中、框选与标签目标只读 `texts/segments/areas/outlines`，这里天然不可交互。
   */
  readonly selectionTexts?: readonly ShapeText[]
  readonly extent?: DrawingHorizontalExtent
  readonly computedAnchors?: readonly ResolvedDrawingAnchor[]
  /** 形状自定义手柄；缺省由锚点 + 槽位投影。 */
  readonly handles?: readonly ShapeHandle[]
  /** 形状参与自动价格范围的实际区间；缺省按锚点价格。 */
  readonly priceRange?: { readonly min: number; readonly max: number }
  /** 选中态的可点控件；与绘制使用同一份布局。 */
  readonly controls?: readonly ShapeControlRegion[]
}

/** 形状的完整定义：元信息、锚点、参数、样式与几何行为。 */
export interface DrawingType {
  readonly kind: DrawingKind
  readonly label: string
  readonly group: DrawingGroupId
  readonly agentExposed: boolean
  readonly axisLabels: 'both' | 'price' | 'time'
  readonly defaultExtend?: LineExtend
  /** 是否暴露延伸设置；字段由 base 统一生成。 */
  readonly extendEditable?: boolean
  /** 是否以 DrawingText 为内容；字段由 base 统一生成。 */
  readonly textIsContent?: boolean
  /** 是否暴露坐标编辑；多空计划等有专用编辑器时关闭。 */
  readonly pointsEditable?: boolean
  /** 整组拖拽是否钳制在已有数据右边界。 */
  readonly clampBodyToDataEnd?: boolean
  /** 锚点拖拽是否限制在已有数据的右边界。 */
  readonly clampAnchorToDataEnd?: boolean
  /** 放置手势：逐点点击，或按下拖拽一次成形；拖拽要求恰好两个输入锚点。 */
  readonly placement: 'click' | 'drag'
  /** 填充在命中中的类别；缺省由基类声明为 body。 */
  readonly fillHit: DrawingFillHit

  /** 数据型图元声明更细周期窗口；纯函数，命中与预览路径同样会调用。 */
  dataQuery?(drawing: ResolvedDrawingObject, frame: DrawingDataFrame): DrawingSeriesQuery | null

  /** 输入锚点、持久锚点与物化规则。 */
  anchorSpec(): AnchorSpec
  /** 类型化参数的默认值、持久化/输入解析与可编辑声明。 */
  readonly params: TypedParamsCodec<Record<string, unknown>>
  /** 默认样式与可编辑能力。 */
  styleSpec(): StyleSpec
  /** 该 kind 的全部可编辑设置；由样式、参数、标签、坐标与可见性统一拼装。 */
  settings(): SettingsSchema
  /** 一键预设；缺省没有，由需要档位集合的形状覆盖。 */
  presets?(): readonly SettingsPreset[]
  /** 标签目标的显示名、位置能力与默认选择；由形状覆盖，缺省取通用规则。 */
  labelTargetSpecs?(params: Readonly<Record<string, unknown>>): readonly DrawingLabelTargetSpec[]
  /** 新图元自带的文字内容（文字工具）。 */
  defaultText?(): DrawingText | undefined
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
