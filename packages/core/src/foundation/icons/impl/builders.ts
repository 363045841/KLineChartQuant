/**
 * 图标 AST 紧凑图元构造器：消除重复 tag 字面量模板，同时保持 100% 严格静态类型。
 */
import type {
  KlcCircleNode,
  KlcGroupNode,
  KlcIconLeafNode,
  KlcLineNode,
  KlcMotionFx,
  KlcNodeStyle,
  KlcPathNode,
  KlcPolygonNode,
  KlcRectNode,
} from '../types.js'

export interface KlcGroupOptions {
  readonly ox?: number
  readonly oy?: number
  readonly stagger?: number
}

export const p = (d: string, style?: KlcNodeStyle): KlcPathNode => ({ tag: 'path', d, ...style })

export const c = (cx: number, cy: number, r: number, style?: KlcNodeStyle): KlcCircleNode => ({
  tag: 'circle',
  cx,
  cy,
  r,
  ...style,
})

export const r = (
  x: number,
  y: number,
  width: number,
  height: number,
  rx?: number,
  style?: KlcNodeStyle,
): KlcRectNode => ({
  tag: 'rect',
  x,
  y,
  width,
  height,
  ...(rx !== undefined ? { rx } : {}),
  ...style,
})

export const l = (
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  style?: KlcNodeStyle,
): KlcLineNode => ({ tag: 'line', x1, y1, x2, y2, ...style })

export const poly = (points: string, style?: KlcNodeStyle): KlcPolygonNode => ({
  tag: 'polygon',
  points,
  ...style,
})

export const g = (
  fx: KlcMotionFx,
  children: readonly KlcIconLeafNode[],
  opts?: KlcGroupOptions,
): KlcGroupNode => ({
  tag: 'g',
  fx,
  ...(opts?.ox !== undefined ? { ox: opts.ox } : {}),
  ...(opts?.oy !== undefined ? { oy: opts.oy } : {}),
  ...(opts?.stagger !== undefined ? { stagger: opts.stagger } : {}),
  children,
})
