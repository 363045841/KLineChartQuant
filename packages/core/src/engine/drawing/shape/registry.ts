/** 内置形状注册表：kind → DrawingType；注册一次即驱动几何、命中、手柄、标签与工具栏元信息。 */

import type { DrawingGeometry, DrawingKind, ResolvedDrawingObject } from '../types.js'
import {
  ArcType,
  ArrowType,
  CircleType,
  CurveType,
  DisjointChannelType,
  EllipseType,
  ExtendedLineType,
  FibRetracementType,
  FlatLineType,
  InfoLineType,
  LabelType,
  ParallelChannelType,
  RayType,
  RectangleType,
  RegressionChannelType,
  RotatedRectType,
  SingleAnchorLineType,
  TrendAngleType,
  TrendLineType,
  TriangleType,
} from './builtins.js'
import { shapeToPrimitives } from './paint.js'
import type { DrawingType, ShapeContext } from './types.js'

/** 内置形状，顺序即工具栏/Agent 的枚举顺序。 */
export const BUILTIN_DRAWING_TYPES: readonly DrawingType[] = Object.freeze([
  new TrendLineType(),
  new RayType(),
  new ExtendedLineType(),
  new SingleAnchorLineType('horizontal-line', '水平线', 'price'),
  new SingleAnchorLineType('horizontal-ray', '水平射线', 'price'),
  new SingleAnchorLineType('vertical-line', '垂直线', 'time'),
  new SingleAnchorLineType('cross-line', '十字线', 'both'),
  new InfoLineType(),
  new TrendAngleType(),
  new FibRetracementType(),
  new RectangleType(),
  new LabelType(),
  new ArrowType(),
  new ParallelChannelType(),
  new RegressionChannelType(),
  new FlatLineType(),
  new DisjointChannelType(),
  new TriangleType(),
  new EllipseType(),
  new CircleType(),
  new ArcType(),
  new CurveType(),
  new RotatedRectType(),
])

/** kind → 内置形状。 */
const BUILTIN_BY_KIND: ReadonlyMap<DrawingKind, DrawingType> = new Map(
  BUILTIN_DRAWING_TYPES.map((type) => [type.kind, type]),
)

/** 取内置形状；未知 kind 返回 undefined。 */
function builtinDrawingType(kind: DrawingKind): DrawingType | undefined {
  return BUILTIN_BY_KIND.get(kind)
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
    this.types.set(type.kind, type)
  }

  /** 按 kind 取形状。 */
  get(kind: DrawingKind): DrawingType | undefined {
    return this.types.get(kind)
  }

  /** 计算图元几何并转换为公共 primitive。 */
  compute(drawing: ResolvedDrawingObject, context: ShapeContext): DrawingGeometry | null {
    const type = this.types.get(drawing.kind)
    if (!type) return null
    const geometry = type.geometry(drawing, context)
    if (!geometry) return null
    return {
      primitives: shapeToPrimitives(drawing, geometry, type),
      ...(geometry.computedAnchors === undefined
        ? {}
        : { computedAnchors: [...geometry.computedAnchors] }),
      ...(geometry.handles === undefined ? {} : { handles: geometry.handles }),
      ...(geometry.priceRange === undefined ? {} : { priceRange: geometry.priceRange }),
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
