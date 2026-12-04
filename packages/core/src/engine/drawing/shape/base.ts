/** DrawingType 的公共缺省：锚点、参数、样式、范围与投影辅助，子类只覆盖差异。 */

import type { DrawingLabelTarget, DrawingStyle, LineExtend } from '@363045841yyt/klinechart-plot-contracts'
import { GENERIC_ERROR_CODES, KLineChartError } from '@/errors.js'
import type { Point } from '@/foundation/geometry/index.js'
import { DEFAULT_DRAWING_STROKE } from '@/foundation/tokens/index.js'
import { anchorExtent } from '../geometry/impl/drawingExtent.js'
import type { MovingAnchor } from '../interaction/types.js'
import type {
  DrawingHorizontalExtent,
  DrawingKind,
  DrawingLabels,
  PersistedDrawingAnchor,
  PointDrawingAnchor,
  ResolvedDrawingAnchor,
  ResolvedDrawingObject,
} from '../types.js'
import type {
  AnchorSlot,
  AnchorSpec,
  DrawingGroupId,
  DrawingProjection,
  DrawingStyleKey,
  DrawingType,
  ParamsCodec,
  ShapeGeometry,
  ShapeSegment,
  StyleSpec,
  TypedParamsCodec,
} from './types.js'

/** 两轴自由的点锚点槽位。 */
export function pointSlot(role: string, free: AnchorSlot['free'] = 'both'): AnchorSlot {
  return { role, free, storage: 'point' }
}

/** 点锚点物化：输入直接作为持久锚点。 */
function identityMaterialize(
  anchors: ReadonlyArray<PersistedDrawingAnchor>,
): PersistedDrawingAnchor[] {
  return anchors.map((anchor) => ({ ...anchor }))
}

/**
 * 构造点锚点契约。
 * @param inputCount 用户点击次数
 * @param persistedCount 持久锚点数，缺省与输入一致
 * @param materialize 输入到持久锚点的补齐规则
 */
export function pointAnchorSpec(
  inputCount: number,
  persistedCount = inputCount,
  materialize: AnchorSpec['materialize'] = identityMaterialize,
): AnchorSpec {
  const slots = (count: number): AnchorSlot[] =>
    Array.from({ length: count }, (_, index) => pointSlot(`p${index + 1}`))
  return { inputs: slots(inputCount), slots: slots(persistedCount), materialize }
}

/** 输入与持久锚点一致时的契约。 */
export function identityAnchorSpec(
  inputs: readonly AnchorSlot[],
  slots: readonly AnchorSlot[] = inputs,
): AnchorSpec {
  return { inputs, slots, materialize: identityMaterialize }
}

/** 默认图元样式；形状可覆盖默认值，但颜色必须引用 Token。 */
const BASE_DRAWING_STYLE: DrawingStyle = Object.freeze({
  stroke: DEFAULT_DRAWING_STROKE,
  strokeWidth: 1,
  strokeStyle: 'solid',
})

/** 构造样式声明：默认样式 + 用户可编辑字段。 */
export function defaultStyleSpec(
  options: { fill?: boolean; editable?: readonly DrawingStyleKey[] } = {},
): StyleSpec {
  const editable: readonly DrawingStyleKey[] =
    options.editable ?? (options.fill ? ['fill', 'stroke'] : ['stroke'])
  return {
    defaults: () => ({ ...BASE_DRAWING_STYLE }),
    editable: () => editable,
  }
}

/** 无参数形状的 codec：域内确实没有可配置参数。 */
const EMPTY_PARAMS_CODEC: TypedParamsCodec<Record<string, unknown>> = Object.freeze({
  defaults: () => ({}),
  parse: () => ({}),
  fields: () => [],
})

/** 非法参数统一按领域错误抛出，避免静默回到默认值。 */
export function invalidDrawingParams(kind: string, message: string): never {
  throw new KLineChartError(GENERIC_ERROR_CODES.INVALID_PARAM, message, {
    details: { kind },
  })
}

/** 所有内置形状的公共基类。 */
export abstract class BaseDrawingType implements DrawingType {
  abstract readonly kind: DrawingKind
  abstract readonly label: string
  abstract readonly group: DrawingGroupId

  readonly agentExposed: boolean = true
  readonly placement: 'click' | 'drag' = 'click'
  readonly axisLabels: 'both' | 'price' | 'time' = 'both'
  readonly defaultExtend: LineExtend = 'none'
  readonly clampAnchorToDataEnd: boolean = false
  readonly clampBodyToDataEnd: boolean = false

  /** 参数 codec；有参数的形状覆盖它，几何与文档都走同一份解析。 */
  protected paramsCodec(): TypedParamsCodec<Record<string, unknown>> {
    return EMPTY_PARAMS_CODEC
  }

  /** 文档层消费的非泛型入口。 */
  get params(): ParamsCodec {
    const codec = this.paramsCodec()
    return {
      defaults: () => codec.defaults(),
      parse: (raw) => codec.parse(raw),
      fields: () => codec.fields(),
    }
  }

  /** 缺省锚点：两个两轴自由点。 */
  anchorSpec(): AnchorSpec {
    return pointAnchorSpec(2)
  }

  /** 缺省样式：单描边、用户可改线条色。 */
  styleSpec(): StyleSpec {
    return defaultStyleSpec()
  }

  /** 可编辑标签目标。 */
  labelTargets(_params: Readonly<Record<string, unknown>>): readonly DrawingLabelTarget[] {
    return []
  }

  /** 新图元自带标签。 */
  defaultLabels(): DrawingLabels | undefined {
    return undefined
  }

  /** 水平可见范围按锚点包围盒；延长语义由实例或缺省声明决定。 */
  extent(drawing: ResolvedDrawingObject): DrawingHorizontalExtent {
    return anchorExtent(drawing.anchors, drawing.extend ?? this.defaultExtend)
  }

  abstract geometry(
    drawing: ResolvedDrawingObject,
    projection: DrawingProjection,
  ): ShapeGeometry | null

  /** 可选：拖拽跟随规则。 */
  dragFollowers?(index: number): readonly MovingAnchor[]

  /** 可选：跨锚点约束。 */
  constrain?(anchors: PersistedDrawingAnchor[]): void
}

/** 是否为点锚点；历史数据可省略 type，缺省即点锚点。 */
export function isPointAnchor(
  anchor: PersistedDrawingAnchor,
): anchor is PointDrawingAnchor {
  return anchor.type !== 'horizontal' && anchor.type !== 'vertical'
}

/** 投影一个普通点锚点；单轴锚点不参与点几何。 */
export function projectPoint(
  projection: DrawingProjection,
  anchor: ResolvedDrawingAnchor,
): Point | null {
  if (!isPointAnchor(anchor)) return null
  const x = projection.xOf(anchor.index)
  const y = projection.yOf(anchor.price)
  return Number.isFinite(x) && Number.isFinite(y) ? { x, y } : null
}

/** 投影全部锚点；任一锚点不可投影时返回 null。 */
export function projectPoints(
  projection: DrawingProjection,
  anchors: ReadonlyArray<ResolvedDrawingAnchor>,
): Point[] | null {
  const points: Point[] = []
  for (const anchor of anchors) {
    const point = projectPoint(projection, anchor)
    if (!point) return null
    points.push(point)
  }
  return points
}

/** 两个屏幕点是否重合。 */
export function isDegenerate(a: Point, b: Point): boolean {
  return a.x === b.x && a.y === b.y
}

/** 由两个屏幕点生成线段；重合时不产生线段。 */
export function segment(
  a: Point,
  b: Point,
  labelTarget?: DrawingLabelTarget,
  extend?: ShapeSegment['extend'],
): ShapeSegment | null {
  if (isDegenerate(a, b)) return null
  return {
    a,
    b,
    ...(labelTarget === undefined ? {} : { labelTarget }),
    ...(extend === undefined ? {} : { extend }),
  }
}

/** 过滤掉空线段。 */
export function compactSegments(items: ReadonlyArray<ShapeSegment | null>): ShapeSegment[] {
  return items.filter((item): item is ShapeSegment => item !== null)
}
