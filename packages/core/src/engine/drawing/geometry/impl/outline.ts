/**
 * 屏幕空间轮廓采样：圆、椭圆、圆弧、二次贝塞尔与旋转矩形的唯一几何来源。
 *
 * 图形定义用它生成绘制原语，命中检测用它生成边与内部区域；两侧共享同一份
 * 采样结果，避免曲线出现「画出来」与「点得中」两套坐标。
 */

import type { Point } from '@/foundation/geometry/index.js'

/** 每个采样段的目标像素长度；段数随屏幕尺寸增长，缩放时保持平滑。 */
const PIXELS_PER_SEGMENT = 3
/** 最少段数；极小图形仍保留可用轮廓。 */
const MIN_SEGMENTS = 24
/** 最多段数；避免超大缩放时生成过多点。 */
const MAX_SEGMENTS = 256

/** 按轮廓长度换算采样段数。 */
function segmentCount(length: number): number {
  if (!Number.isFinite(length) || length <= 0) return MIN_SEGMENTS
  return Math.min(MAX_SEGMENTS, Math.max(MIN_SEGMENTS, Math.ceil(length / PIXELS_PER_SEGMENT)))
}

/** 归一化外接框；两个对角点谁先谁后都不影响结果。 */
function normalizeRect(
  a: Point,
  b: Point,
): { left: number; right: number; top: number; bottom: number } {
  return {
    left: Math.min(a.x, b.x),
    right: Math.max(a.x, b.x),
    top: Math.min(a.y, b.y),
    bottom: Math.max(a.y, b.y),
  }
}

/** 椭圆周长（Ramanujan 近似），仅用于决定采样密度。 */
function ellipsePerimeter(rx: number, ry: number): number {
  return Math.PI * (3 * (rx + ry) - Math.sqrt((3 * rx + ry) * (rx + 3 * ry)))
}

/**
 * 椭圆轮廓：两个对角点确定外接框。
 *
 * @param a 外接框对角点
 * @param b 另一个对角点
 * @returns 逆时针闭合轮廓；退化外接框返回空数组
 */
export function ellipseOutline(a: Point, b: Point): Point[] {
  const { left, right, top, bottom } = normalizeRect(a, b)
  const rx = (right - left) / 2
  const ry = (bottom - top) / 2
  if (!(rx > 0) || !(ry > 0)) return []
  const cx = (left + right) / 2
  const cy = (top + bottom) / 2
  const count = segmentCount(ellipsePerimeter(rx, ry))
  const points: Point[] = []
  for (let index = 0; index < count; index += 1) {
    const angle = (Math.PI * 2 * index) / count
    points.push({ x: cx + rx * Math.cos(angle), y: cy + ry * Math.sin(angle) })
  }
  return points
}

/**
 * 屏幕正圆：圆心与圆周上一点确定半径。
 *
 * 半径取当前投影下的屏幕距离，因此缩放时圆跟着放大缩小，与 Vela 的语义一致。
 *
 * @param center 圆心
 * @param edge 圆周上一点
 * @returns 闭合轮廓；半径为 0 时返回空数组
 */
export function circleOutline(center: Point, edge: Point): Point[] {
  const radius = Math.hypot(edge.x - center.x, edge.y - center.y)
  if (!(radius > 0)) return []
  const count = segmentCount(Math.PI * 2 * radius)
  const points: Point[] = []
  for (let index = 0; index < count; index += 1) {
    const angle = (Math.PI * 2 * index) / count
    points.push({ x: center.x + radius * Math.cos(angle), y: center.y + radius * Math.sin(angle) })
  }
  return points
}

/**
 * 半椭圆拱：弦两端点 + 拱顶锚点确定拱高，向拱顶一侧拱起。
 *
 * @param chordA 弦起点
 * @param chordB 弦终点
 * @param apex 拱顶锚点；缺失时退化为半圆
 * @returns 从弦起点到弦终点的开放轮廓；弦长为 0 时返回空数组
 */
export function arcOutline(chordA: Point, chordB: Point, apex?: Point): Point[] {
  const dx = chordB.x - chordA.x
  const dy = chordB.y - chordA.y
  const length = Math.hypot(dx, dy)
  if (!(length > 0)) return []
  const ux = dx / length
  const uy = dy / length
  // 屏幕坐标 y 向下，逆时针旋转 90° 得到指向上方的法线。
  const nx = uy
  const ny = -ux
  const radius = length / 2
  const center = { x: (chordA.x + chordB.x) / 2, y: (chordA.y + chordB.y) / 2 }
  // 拱高取拱顶锚点到弦的有符号距离；没有拱顶时按半圆处理。
  const height = apex ? (apex.x - center.x) * nx + (apex.y - center.y) * ny : radius
  if (!(Math.abs(height) > 0)) return [chordA, chordB]
  const count = segmentCount(Math.PI * radius)
  const points: Point[] = []
  for (let index = 0; index <= count; index += 1) {
    // 从弦起点扫到弦终点：t=0 落在 A，t=π 落在 B。
    const angle = Math.PI - (Math.PI * index) / count
    points.push({
      x: center.x + radius * (ux * Math.cos(angle) + nx * Math.sin(angle) * (height / radius)),
      y: center.y + radius * (uy * Math.cos(angle) + ny * Math.sin(angle) * (height / radius)),
    })
  }
  return points
}

/**
 * 二次贝塞尔曲线：起点、终点、控制点三个锚点。
 *
 * @param start 起点
 * @param end 终点
 * @param control 控制点
 * @returns 开放轮廓；三点重合时返回空数组
 */
export function curveOutline(start: Point, end: Point, control: Point): Point[] {
  const length =
    Math.hypot(control.x - start.x, control.y - start.y) +
    Math.hypot(end.x - control.x, end.y - control.y)
  if (!(length > 0)) return []
  const count = segmentCount(length)
  const points: Point[] = []
  for (let index = 0; index <= count; index += 1) {
    const t = index / count
    const inverse = 1 - t
    points.push({
      x: inverse * inverse * start.x + 2 * inverse * t * control.x + t * t * end.x,
      y: inverse * inverse * start.y + 2 * inverse * t * control.y + t * t * end.y,
    })
  }
  return points
}

/**
 * 四分之一椭圆：以 origin 为中心，沿 +X/+Y 方向采样到 (rx, ry) 端点。
 *
 * 江恩方用它绘制从起点角出发的同心弧；负半径表示方向相反，与两个锚点的
 * 对角方向保持一致。采样密度按弧长决定，缩放时保持平滑。
 *
 * @param origin 弧心（屏幕坐标）
 * @param rx X 方向半径（可为负）
 * @param ry Y 方向半径（可为负）
 * @returns 从 (origin.x + rx, origin.y) 到 (origin.x, origin.y + ry) 的开放轮廓
 */
export function quarterEllipseOutline(origin: Point, rx: number, ry: number): Point[] {
  if (!Number.isFinite(rx) || !Number.isFinite(ry) || (rx === 0 && ry === 0)) return []
  const length = (Math.PI / 2) * (Math.abs(rx) + Math.abs(ry)) * 0.5
  const count = segmentCount(length)
  const points: Point[] = []
  for (let index = 0; index <= count; index += 1) {
    const angle = (Math.PI / 2) * (index / count)
    points.push({
      x: origin.x + rx * Math.cos(angle),
      y: origin.y + ry * Math.sin(angle),
    })
  }
  return points
}

/**
 * 旋转矩形：两个锚点确定基线，第三个锚点到基线的有符号距离确定宽度。
 *
 * @param a 基线起点
 * @param b 基线终点
 * @param width 决定宽度的点
 * @returns 闭合四角轮廓；基线或宽度退化时返回空数组
 */
export function rotatedRectOutline(a: Point, b: Point, width: Point): Point[] {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const length = Math.hypot(dx, dy)
  if (!(length > 0)) return []
  const nx = -dy / length
  const ny = dx / length
  const offset = (width.x - a.x) * nx + (width.y - a.y) * ny
  if (!(Math.abs(offset) > 0)) return []
  const shift = { x: nx * offset, y: ny * offset }
  return [a, b, { x: b.x + shift.x, y: b.y + shift.y }, { x: a.x + shift.x, y: a.y + shift.y }]
}
