/** DrawingType 的公共缺省：锚点数量、范围、标签与物化行为，子类只覆盖差异。 */

import type { DrawingLabelTarget, LineExtend } from '@363045841yyt/klinechart-plot-contracts'
import type { Point } from '@/foundation/geometry/index.js'
import { anchorExtent } from '../geometry/impl/drawingExtent.js'
import type { MovingAnchor } from '../interaction/types.js'
import type {
  DrawingHorizontalExtent,
  DrawingKind,
  DrawingLabels,
  PersistedDrawingAnchor,
  ResolvedDrawingObject,
} from '../types.js'
import type { AnchorSlot, DrawingType, ShapeContext, ShapeGeometry } from './types.js'

/** 两轴自由的点锚点槽位。 */
export function pointSlot(role: string, free: AnchorSlot['free'] = 'both'): AnchorSlot {
  return { role, free, storage: 'point' }
}

/** 无缺省参数的共享空对象。 */
const EMPTY_PARAMS: Readonly<Record<string, unknown>> = Object.freeze({})

/** 所有内置形状的公共基类。 */
export abstract class BaseDrawingType implements DrawingType {
  abstract readonly kind: DrawingKind
  abstract readonly label: string
  abstract readonly group: string

  readonly filled: boolean = false
  readonly agentExposed: boolean = true
  readonly placement: 'click' | 'drag' = 'click'
  readonly axisLabels: 'both' | 'price' | 'time' = 'both'
  readonly defaultExtend: LineExtend = 'none'
  readonly clampAnchorToDataEnd: boolean = false
  readonly clampBodyToDataEnd: boolean = false

  /** 缺省锚点：两个两轴自由点。 */
  anchorSchema(): { input: 1 | 2 | 3; slots: readonly AnchorSlot[] } {
    return { input: 2, slots: [pointSlot('start'), pointSlot('end')] }
  }

  /** 可编辑标签目标。 */
  labelTargets(_params: Readonly<Record<string, unknown>>): readonly DrawingLabelTarget[] {
    return []
  }

  /** 新图元缺省参数。 */
  defaultParams(): Readonly<Record<string, unknown>> {
    return EMPTY_PARAMS
  }

  /** 新图元自带标签。 */
  defaultLabels(): DrawingLabels | undefined {
    return undefined
  }

  /** 输入锚点直接作为持久锚点。 */
  materialize(
    anchors: ReadonlyArray<PersistedDrawingAnchor>,
    _createAnchorId: () => string,
  ): PersistedDrawingAnchor[] {
    return [...anchors]
  }

  /** 水平可见范围按锚点包围盒；延长语义由实例或缺省声明决定。 */
  extent(drawing: ResolvedDrawingObject): DrawingHorizontalExtent {
    return anchorExtent(drawing.anchors, drawing.extend ?? this.defaultExtend)
  }

  abstract geometry(drawing: ResolvedDrawingObject, context: ShapeContext): ShapeGeometry | null

  /** 可选：拖拽跟随规则。 */
  dragFollowers?(index: number): readonly MovingAnchor[]

  /** 可选：跨锚点约束。 */
  constrain?(anchors: PersistedDrawingAnchor[]): void
}

/** 投影一个锚点；任一轴不可用即视为不可投影。 */
export function projectPoint(
  context: ShapeContext,
  anchor: ResolvedDrawingObject['anchors'][number],
): Point | null {
  const point = context.toScreen(anchor)
  return Number.isFinite(point.x) && Number.isFinite(point.y) ? point : null
}

/** 投影全部锚点；任一锚点不可投影时返回 null。 */
export function projectPoints(
  context: ShapeContext,
  anchors: ReadonlyArray<ResolvedDrawingObject['anchors'][number]>,
): Point[] | null {
  const points: Point[] = []
  for (const anchor of anchors) {
    const point = projectPoint(context, anchor)
    if (!point) return null
    points.push(point)
  }
  return points
}

/** 两个屏幕点是否重合。 */
export function isDegenerate(a: Point, b: Point): boolean {
  return a.x === b.x && a.y === b.y
}
