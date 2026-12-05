/**
 * 两条线段的交点：纯屏幕几何，不依赖 Canvas。
 *
 * 头肩颈线需要把两谷连线裁到首尾腿的交叉处；平行、共线或交点不在两条线段内时
 * 返回 null，由调用方保留原始端点。
 */

import type { Point } from '@/foundation/geometry/index.js'

/** 求两条线段所在直线的交点；交点必须同时落在线段范围内。 */
export function segmentIntersection(
  a: Point,
  b: Point,
  c: Point,
  d: Point,
): Point | null {
  const r = { x: b.x - a.x, y: b.y - a.y }
  const s = { x: d.x - c.x, y: d.y - c.y }
  const denominator = r.x * s.y - r.y * s.x
  if (Math.abs(denominator) < 1e-9) return null

  const offset = { x: c.x - a.x, y: c.y - a.y }
  const t = (offset.x * s.y - offset.y * s.x) / denominator
  const u = (offset.x * r.y - offset.y * r.x) / denominator
  if (t < 0 || t > 1 || u < 0 || u > 1) return null
  return { x: a.x + r.x * t, y: a.y + r.y * t }
}
