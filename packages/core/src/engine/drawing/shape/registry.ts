/** 内置形状注册表：kind → DrawingType；注册一次即驱动几何、命中、手柄、工具栏与 Agent 元信息。 */

import type { DrawingGeometry, DrawingKind, ResolvedDrawingObject } from '../types.js'
import { LabelType, RectangleType } from './annotations.js'
import { resolveShapeGeometry } from './base.js'
import {
  DisjointChannelType,
  FlatLineType,
  ParallelChannelType,
  RegressionChannelType,
} from './channels.js'
import { HORIZONTAL_FIB_TYPES } from './fib.js'
import { EXTRA_FIB_TYPES } from './extraFib.js'
import { EXTRA_TOOLS } from './extraTools.js'
import { GannBoxType, GannFanType, GannSquareType } from './gann.js'
import {
  ArrowType,
  ExtendedLineType,
  InfoLineType,
  RayType,
  SingleAnchorLineType,
  TrendAngleType,
  TrendLineType,
} from './lines.js'
import { DatePriceRangeType } from './measure.js'
import {
  ArcType,
  CircleType,
  CurveType,
  EllipseType,
  RotatedRectType,
  TriangleType,
} from './outlines.js'
import { shapeToPrimitives } from './paint.js'
import {
  AbcdType,
  BatType,
  ButterflyType,
  CrabType,
  CypherType,
  ElliottCorrectionType,
  ElliottImpulseType,
  GartleyType,
  HeadShouldersType,
  SharkType,
  XabcdType,
} from './patterns.js'
import { PositionType } from './position.js'
import type { DrawingProjection, DrawingType } from './types.js'

/** 内置形状，顺序即工具栏与 Agent 的枚举顺序。 */
export const BUILTIN_DRAWING_TYPES: readonly DrawingType[] = Object.freeze([
  // lines
  new TrendLineType(),
  new RayType(),
  new ExtendedLineType(),
  new SingleAnchorLineType('horizontal-line', '水平线', 'price'),
  new SingleAnchorLineType('horizontal-ray', '水平射线', 'price'),
  new SingleAnchorLineType('vertical-line', '垂直线', 'time'),
  new SingleAnchorLineType('cross-line', '十字线', 'both'),
  new InfoLineType(),
  new TrendAngleType(),
  // channels
  new ParallelChannelType(),
  new RegressionChannelType(),
  new FlatLineType(),
  new DisjointChannelType(),
  // annotations
  new RectangleType(),
  new ArrowType(),
  new LabelType(),
  // measure
  new DatePriceRangeType(),
  new PositionType(),
  // fibonacci
  ...HORIZONTAL_FIB_TYPES,
  // shapes
  new TriangleType(),
  new EllipseType(),
  new CircleType(),
  new ArcType(),
  new CurveType(),
  new RotatedRectType(),
  // gann
  new GannBoxType(),
  new GannFanType(),
  new GannSquareType(),
  // patterns
  new ElliottImpulseType(),
  new ElliottCorrectionType(),
  new XabcdType(),
  new AbcdType(),
  new HeadShouldersType(),
  new GartleyType(),
  new BatType(),
  new ButterflyType(),
  new CrabType(),
  new SharkType(),
  new CypherType(),
  ...EXTRA_FIB_TYPES,
  ...EXTRA_TOOLS,
])

/** kind → 内置形状。 */
const BUILTIN_BY_KIND: ReadonlyMap<DrawingKind, DrawingType> = new Map(
  BUILTIN_DRAWING_TYPES.map((type) => [type.kind, type]),
)

/** 取内置形状；未知 kind 返回 undefined。 */
function builtinDrawingType(kind: DrawingKind): DrawingType | undefined {
  return BUILTIN_BY_KIND.get(kind)
}

/** 取内置形状；未知 kind 返回 undefined。 */
export function findDrawingType(kind: DrawingKind): DrawingType | undefined {
  return builtinDrawingType(kind)
}

/** 按 kind 取形状；元信息与命中路径在未注册时抛错，避免静默使用错误几何。 */
export function requireDrawingType(kind: DrawingKind): DrawingType {
  const type = builtinDrawingType(kind)
  if (!type) throw new Error(`Unknown drawing kind '${kind}'.`)
  return type
}

/** 注册表：计算几何与范围，供帧投影和命中复用。 */
export class DrawingTypeRegistry {
  private readonly types = new Map<DrawingKind, DrawingType>()

  /** 注册（或覆盖）一种形状。 */
  register(type: DrawingType): void {
    // 拖拽放置只对“按下 → 拖出终点”的两锚点形状成立；输入数不符在注册期暴露。
    const inputs = type.anchorSpec().inputs.length
    if (type.placement === 'drag' && inputs !== 2) {
      throw new TypeError(
        `Drawing type '${type.kind}' uses drag placement but declares ${inputs} input anchors.`,
      )
    }
    this.types.set(type.kind, type)
  }

  /** 按 kind 取形状。 */
  get(kind: DrawingKind): DrawingType | undefined {
    return this.types.get(kind)
  }

  /** 计算图元几何并转换为公共 primitive。 */
  compute(drawing: ResolvedDrawingObject, projection: DrawingProjection): DrawingGeometry | null {
    const type = this.types.get(drawing.kind)
    if (!type) return null
    const geometry = resolveShapeGeometry(type, drawing, projection)
    if (!geometry) return null
    return {
      primitives: shapeToPrimitives(drawing, geometry, type),
      ...(geometry.computedAnchors === undefined
        ? {}
        : { computedAnchors: [...geometry.computedAnchors] }),
      ...(geometry.handles === undefined ? {} : { handles: geometry.handles }),
      ...(geometry.priceRange === undefined ? {} : { priceRange: geometry.priceRange }),
      ...(geometry.controls === undefined ? {} : { controls: geometry.controls }),
    }
  }

  /** 图元水平可见范围。 */
  extent(drawing: ResolvedDrawingObject): { start: number | null; end: number | null } {
    const type = this.types.get(drawing.kind)
    if (!type) return { start: null, end: null }
    return type.extent(drawing)
  }
}

/** 把全部内置形状注册到给定注册表。 */
export function registerBuiltinDrawingTypes(registry: DrawingTypeRegistry): void {
  for (const type of BUILTIN_DRAWING_TYPES) registry.register(type)
}
