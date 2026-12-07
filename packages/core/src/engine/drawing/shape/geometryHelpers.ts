/** 绘图几何的共享纯函数：射线延伸、圆弧采样、螺旋采样。 */

import type { Point } from '@/foundation/geometry/index.js'

/** 从 from 指向 to 的射线延伸到视口边缘；返回裁剪后的线段端点。 */
export function extendRay(
  from: Point,
  to: Point,
  dir: 'left' | 'right',
  width: number,
  height: number,
): { a: Point; b: Point } {
  const dx = to.x - from.x
  const dy = to.y - from.y
  if (Math.abs(dx) < 1e-9) {
    return { a: from, b: { x: from.x, y: dy >= 0 ? height : 0 } }
  }
  const edgeX = dir === 'right' ? width : 0
  const t = (edgeX - from.x) / dx
  const scale = Number.isFinite(t) && t > 1 ? t : 1
  return { a: from, b: { x: from.x + dx * scale, y: from.y + dy * scale } }
}

/** 同心圆弧采样；sweep 为 [a0, a1]，ratio 作用于半径。 */
export function arcPoints(
  cx: number,
  cy: number,
  radius: number,
  a0: number,
  a1: number,
  ratio = 1,
  samples = 64,
): Point[] {
  const r = radius * ratio
  const sweep = a1 - a0
  const steps = Math.max(2, Math.ceil(samples * Math.max(0.25, Math.abs(sweep) / (Math.PI * 2))))
  const points: Point[] = []
  for (let i = 0; i <= steps; i += 1) {
    const angle = a0 + (sweep * i) / steps
    points.push({ x: cx + r * Math.cos(angle), y: cy + r * Math.sin(angle) })
  }
  return points
}

/** 黄金螺旋采样；对齐 Vela 的 FibSpiral 公式。 */
export function spiralPoints(
  center: Point,
  edge: Point,
  maxSweep = Math.PI,
): Point[] | null {
  const phi = 1.6180339887
  const growth = Math.log(phi) / (Math.PI / 2)
  const step = Math.PI / 64
  const radius0 = Math.hypot(edge.x - center.x, edge.y - center.y)
  if (radius0 < 1) return null
  const theta0 = Math.atan2(edge.y - center.y, edge.x - center.x)
  const minS = Math.max(Math.log(0.5 / radius0) / growth, -8 * Math.PI * 2)
  const points: Point[] = []
  for (let s = minS; s <= maxSweep; s += step) {
    const r = radius0 * Math.exp(growth * s)
    const angle = theta0 + s
    points.push({ x: center.x + r * Math.cos(angle), y: center.y + r * Math.sin(angle) })
  }
  return points
}

/** 两点之间的像素距离。 */
export function distance(a: Point, b: Point): number {
  return Math.hypot(b.x - a.x, b.y - a.y)
}
