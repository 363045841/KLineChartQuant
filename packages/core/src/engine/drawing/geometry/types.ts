/**
 * geometry 子模块对外契约：指针落点锚点、落点约束选项与线表类型。
 *
 * 仅存放跨子模块引用或被 barrel 公开的类型与常量；几何实现细节留在 impl/。
 * 本文件不得 import 同子模块 impl/。
 */

import type { DrawingStyle } from '@363045841yyt/klinechart-plot-contracts'
import type { FrameCoordinates } from '@/foundation/geometry/frameCoordinates.js'
import type { Point } from '@/foundation/geometry/index.js'
import type { TimeFormatter } from '@/foundation/time/index.js'
import type { KLineData } from '@/foundation/types/price.js'
import type { MagnetSnapConfig, SnapCandidate } from '../magnet/types.js'
import type {
  DrawingLabelTarget,
  DrawingObject,
  PersistedDrawingAnchor,
  ResolvedDrawingObject,
} from '../types.js'

/**
 * 可投影为屏幕坐标的锚点形状。
 *
 * 投影只读取类型、时间与价格；持久化锚点与交互期待定锚点都满足它，
 * 因此取参考点时不需要为待定锚点伪造持久化 id。
 */
/** 可投影锚点：按联合成员分别去掉 id，再让 id 可选；不能对联合直接 Omit。 */
export type ProjectableAnchor = PersistedDrawingAnchor extends infer Anchor
  ? Anchor extends PersistedDrawingAnchor
    ? Omit<Anchor, 'id'> & { id?: string }
    : never
  : never

/** 原始锚点输入（逻辑坐标：时间戳 + 价格） */
export interface InteractionDrawingAnchor {
  /** 稳定的绝对时间戳（ms），未来位置同样由公开坐标服务解析为时间。 */
  time?: number
  /** 价格 */
  price: number
}

/** 由屏幕坐标反解析出的逻辑锚点(时间戳 + 价格)，time 已确定为时间戳；解析失败整体返回 null，不会进入该类型。 */
export interface ResolvedInteractionAnchor extends InteractionDrawingAnchor {
  /** 对应的时间戳（ms），必填。 */
  time: number
}

/** 指针所在 Pane 的几何位置；只读命中不依赖该位置是否已有行情时间。 */
export interface DrawingPointerLocation {
  paneId: string
  /** Pane 局部 X（逻辑像素）。 */
  x: number
  /** Pane 局部 Y（逻辑像素）。 */
  y: number
}

/** 指针命中 Pane 后解析出的完整绘图锚点。 */
export interface DrawingPointerAnchor extends ResolvedInteractionAnchor, DrawingPointerLocation {
  /** 本次落点命中的磁吸候选；未开启磁吸或未命中时为 null。 */
  snap: SnapCandidate | null
}

/** 指针位置的最小形状：只需 client 坐标，便于用缓存的指针位置重算命中。 */
export interface PointerCoordinates {
  clientX: number
  clientY: number
}

/** 锁角档位：90° / 2，整个圆周 8 个方向（含水平与垂直）。 */
export const ANGLE_LOCK_STEP = Math.PI / 4

/**
 * 锁角生效的最小位移（Pane 局部逻辑像素）。
 *
 * 离参考点太近时方向噪声大于意义，低于该值保持自由落点，避免参考点附近抖动。
 */
export const ANGLE_LOCK_MIN_DELTA = 4

/**
 * Shift 锁角：把落点绕参考点投影到最近的 45° 倍数方向上，距离不变。
 *
 * 这是方向约束，与磁吸的值吸附是两个维度：没有候选集合，也没有领域原值，
 * 只改写落点的屏幕向量。参考点由调用方按会话给出（绘制中是上一锚点，
 * 编辑中是同一图元的另一个锚点）。
 */
export interface AngleLockOptions {
  /** 锁角参考点（Pane 局部逻辑像素）。 */
  readonly origin: Point
}

/**
 * resolveDrawingPointer 的可选行为配置。
 *
 * `magnet` 与 `angleLock` 互斥：值吸附会改写方向约束的结果，两者同时给出时锁角优先。
 * 修饰键到这两者的映射由交互层统一决策，宿主只透传 PointerEvent。
 */
export interface ResolveDrawingPointerOptions {
  /** 创建或拖动锚点时吸附当前周期槽位；只读命中和整体平移保留连续坐标。 */
  snapToSlot?: boolean
  /**
   * OHLC 磁吸配置：在坐标反解析前把指针吸附到最近 K 线的价格极值。
   * 仅允许绘图落点/预览路径传入；cursor 命中、框选、标签等路径不得传入，
   * 否则点选命中与框选范围会随吸附漂移。
   */
  magnet?: MagnetSnapConfig
  /** Shift 锁角配置；与 `magnet` 互斥，同时给出时锁角优先。 */
  angleLock?: AngleLockOptions
  /**
   * 出界钳制目标 Pane：指针超出绘图区或该 Pane 时，把落点贴到 Pane 边界后继续解析，
   * 供进行中的多锚点图元保持预览（橡皮筋式贴边）。
   * 命中、框选、标签等只读路径不得传入，否则会在画布外产生假命中。
   */
  clampPaneId?: string
  /** 落点限制在已有数据的右边界，供依赖 K 线区间计算的图元使用。 */
  clampDataEnd?: boolean
}

/** 线中点手柄的拖拽轴：price 上下平移整条线，time 左右平移整条线。 */
export type LineHandleAxis = 'price' | 'time'

/** 图元的一条线：由两个持久化锚点下标定义。 */
export interface DrawingLine {
  readonly labelTarget: DrawingLabelTarget
  /** 起点锚点下标。 */
  readonly from: number
  /** 终点锚点下标。 */
  readonly to: number
  /** 该线中点手柄的拖拽轴；null 表示这条线不开手柄。 */
  readonly handle: LineHandleAxis | null
}

/** 开启中点手柄的线：在所属图元线表中的下标、两端锚点下标与拖拽轴。 */
export interface LineHandle {
  /** 在 {@link getLineHandles} 返回数组中的下标，命中与拖拽以此定位。 */
  readonly index: number
  readonly from: number
  readonly to: number
  /** 拖拽该线时平移的坐标轴。 */
  readonly axis: LineHandleAxis
}

/** 影响文字宽度的样式字段；由形状、命中与渲染共用同一份字体声明。 */
export type DrawingTextStyle = Pick<DrawingStyle, 'bold' | 'italic'>

/** 单行文字宽度度量（px）；形状布局、命中热区与渲染字体都读同一份实现。 */
export type DrawingTextMeasure = (
  text: string,
  fontSize: number,
  style?: DrawingTextStyle,
) => number

/** 一个图元渲染轴的当前帧坐标与对数状态。 */
export interface DrawingFrameAxis {
  readonly axisId: string
  readonly coordinates: FrameCoordinates
  readonly isLogAxis: boolean
}

/**
 * 绘图几何的当前帧输入：渲染帧与命中路径共享同一份锚点解析、投影构造与文字度量。
 *
 * 由 RenderContext 或测试适配器构造，帧内只读；形状与投影不读取视口全局状态。
 */
export interface DrawingFrame {
  readonly plotWidth: number
  readonly paneHeight: number
  readonly scrollLeft: number
  /** 价格文本小数位；跟随品种最小变动价位。 */
  readonly priceDecimals?: number
  readonly range: { readonly start: number; readonly end: number }
  readonly period: string
  /** 当前帧的 K 线快照；数据型图元的窗口与几何共用这一份数组。 */
  readonly seriesData: readonly KLineData[]
  readonly measureText: DrawingTextMeasure
  /** 图元渲染轴（指标对象轴或窗格主轴）的坐标与对数状态。 */
  axisFor(drawing: Pick<DrawingObject, 'id' | 'ownerId'>): DrawingFrameAxis
  /** 解析锚点逻辑索引、数字时间戳与图元颜色；缺失时间时索引为 NaN。 */
  resolveDrawing(drawing: DrawingObject): ResolvedDrawingObject
  /** 时间戳 → 显示文本；与轴标签、锚点坐标文字共用同一规则。 */
  formatTime(timestamp: number): string
}
