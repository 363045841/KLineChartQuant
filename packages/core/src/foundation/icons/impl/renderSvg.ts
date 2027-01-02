/**
 * 零框架耦合的 KCQ Hairline Precision 图标属性计算、原生 DOM 构建与字符串序列化。
 */
import type { KlcIconGrid, KlcIconLeafNode, KlcIconNode, KlcIconSpec } from '../types.js'

const SVG_NS = 'http://www.w3.org/2000/svg'

/** 按原生网格匹配最佳光学笔触密度（对标 Geist 1.5px / SF Symbols 光学字重补偿）。 */
export function resolveKlcGridStrokeWidth(grid: KlcIconGrid): string {
  if (grid === 24) return '1.5'
  if (grid === 18) return '1.35'
  return '1.25'
}

/** 计算叶子或分组节点的语义色与微动效类名列表。 */
export function resolveKlcNodeClassName(node: KlcIconNode): string {
  const classes: string[] = []
  if (node.fx) classes.push(`klc-ic-fx-${node.fx}`)
  if (node.tag !== 'g') {
    if (node.wash) classes.push('klc-ic-wash')
    if (node.strokeTone) classes.push(`klc-ic-s-${node.strokeTone}`)
    if (node.fillTone) classes.push(`klc-ic-f-${node.fillTone}`)
  }
  return classes.join(' ')
}

function formatPct(coord: number, grid: KlcIconGrid): string {
  const pct = Math.round((coord / grid) * 10000) / 100
  return `${pct}%`
}

/** 将视口锚点 (ox, oy) 与错峰序号编码为尺寸无关的 CSS 变量。 */
export function resolveKlcMotionStyle(
  node: KlcIconNode,
  grid: KlcIconGrid = 24,
): string | undefined {
  const parts: string[] = []
  if (node.ox !== undefined) parts.push(`--klc-ox:${formatPct(node.ox, grid)}`)
  if (node.oy !== undefined) parts.push(`--klc-oy:${formatPct(node.oy, grid)}`)
  if (node.stagger) parts.push(`--klc-d:${node.stagger}`)
  return parts.length > 0 ? parts.join(';') : undefined
}

/** 计算叶子图元的标准 SVG 属性字典。 */
export function resolveKlcLeafAttributes(
  node: KlcIconLeafNode,
  grid: KlcIconGrid = 24,
): Record<string, string | number> {
  const attrs: Record<string, string | number> = {}
  const cls = resolveKlcNodeClassName(node)
  if (cls) attrs.class = cls
  const style = resolveKlcMotionStyle(node, grid)
  if (style) attrs.style = style

  if (node.tag === 'path') {
    attrs.d = node.d
    if (node.fx === 'draw') attrs.pathLength = 1
  } else if (node.tag === 'circle') {
    attrs.cx = node.cx
    attrs.cy = node.cy
    attrs.r = node.r
  } else if (node.tag === 'rect') {
    attrs.x = node.x
    attrs.y = node.y
    attrs.width = node.width
    attrs.height = node.height
    if (node.rx !== undefined) attrs.rx = node.rx
  } else if (node.tag === 'line') {
    attrs.x1 = node.x1
    attrs.y1 = node.y1
    attrs.x2 = node.x2
    attrs.y2 = node.y2
    if (node.fx === 'draw') attrs.pathLength = 1
  } else {
    attrs.points = node.points
  }

  if (node.fillSolid) {
    attrs.fill = 'currentColor'
    attrs.stroke = 'none'
  } else if (node.wash) {
    attrs.fill = 'currentColor'
    if (node.w === 0) {
      attrs.stroke = 'none'
    } else if (node.w !== undefined) {
      attrs['stroke-width'] = node.w
    }
  } else if (node.w !== undefined) {
    if (node.w === 0) attrs.stroke = 'none'
    else attrs['stroke-width'] = node.w
  }

  if (node.op !== undefined) attrs.opacity = node.op
  if (node.dash) attrs['stroke-dasharray'] = node.dash
  if (node.cap) attrs['stroke-linecap'] = node.cap
  if (node.join) attrs['stroke-linejoin'] = node.join

  return attrs
}

/** 构造根 `<svg>` 的基础属性。 */
export function resolveKlcRootSvgAttributes(spec: KlcIconSpec): Record<string, string> {
  const presentation =
    spec.presentation === 'neutral'
      ? ' klc-icon--mono klc-icon--static'
      : spec.accent
        ? ` klc-icon--a-${spec.accent}`
        : ''
  return {
    class: `klc-icon klc-icon--${spec.grid}${presentation}`,
    viewBox: `0 0 ${spec.grid} ${spec.grid}`,
    fill: 'none',
    stroke: 'currentColor',
    'stroke-width': resolveKlcGridStrokeWidth(spec.grid),
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
    'aria-hidden': 'true',
  }
}

function appendLeafElement(
  document: Document,
  parent: Element,
  node: KlcIconLeafNode,
  grid: KlcIconGrid,
): void {
  const el = document.createElementNS(SVG_NS, node.tag)
  const attrs = resolveKlcLeafAttributes(node, grid)
  for (const [key, val] of Object.entries(attrs)) {
    el.setAttribute(key, String(val))
  }
  parent.append(el)
}

/** 将图标内容写入现有或新建的原生 DOM `<svg>` 节点（供 Core 图例渲染器差量更新）。 */
export function applyKlcIconToSvgElement(
  document: Document,
  svg: SVGSVGElement,
  spec: KlcIconSpec,
): SVGSVGElement {
  const rootAttrs = resolveKlcRootSvgAttributes(spec)
  for (const [key, val] of Object.entries(rootAttrs)) {
    svg.setAttribute(key, val)
  }
  svg.replaceChildren()
  for (const node of spec.nodes) {
    if (node.tag === 'g') {
      const group = document.createElementNS(SVG_NS, 'g')
      const cls = resolveKlcNodeClassName(node)
      if (cls) group.setAttribute('class', cls)
      const style = resolveKlcMotionStyle(node, spec.grid)
      if (style) group.setAttribute('style', style)
      for (const child of node.children) {
        appendLeafElement(document, group, child, spec.grid)
      }
      svg.append(group)
    } else {
      appendLeafElement(document, svg, node, spec.grid)
    }
  }
  return svg
}

/** 创建完整的原生 DOM `<svg>` 图标节点。 */
export function createKlcIconSvgElement(document: Document, spec: KlcIconSpec): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg')
  return applyKlcIconToSvgElement(document, svg, spec)
}

function serializeAttrs(attrs: Record<string, string | number>): string {
  return Object.entries(attrs)
    .map(([k, v]) => `${k}="${String(v)}"`)
    .join(' ')
}

/** 序列化单枚图标为自包含 `<svg>` 字符串（供 SSR、图鉴导出与快照校验）。 */
export function renderKlcIconSvgString(spec: KlcIconSpec, sizePx?: number): string {
  const rootAttrs: Record<string, string | number> = resolveKlcRootSvgAttributes(spec)
  if (sizePx !== undefined) {
    rootAttrs.width = sizePx
    rootAttrs.height = sizePx
  }
  const inner = spec.nodes
    .map((node) => {
      if (node.tag === 'g') {
        const groupAttrs: Record<string, string> = {}
        const cls = resolveKlcNodeClassName(node)
        if (cls) groupAttrs.class = cls
        const style = resolveKlcMotionStyle(node, spec.grid)
        if (style) groupAttrs.style = style
        const attrStr = serializeAttrs(groupAttrs)
        const open = attrStr ? `<g ${attrStr}>` : '<g>'
        const children = node.children
          .map(
            (child) =>
              `<${child.tag} ${serializeAttrs(resolveKlcLeafAttributes(child, spec.grid))}/>`,
          )
          .join('')
        return `${open}${children}</g>`
      }
      return `<${node.tag} ${serializeAttrs(resolveKlcLeafAttributes(node, spec.grid))}/>`
    })
    .join('')
  return `<svg ${serializeAttrs(rootAttrs)}>${inner}</svg>`
}
