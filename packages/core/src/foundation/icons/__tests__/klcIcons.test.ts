import { JSDOM } from 'jsdom'
import { describe, expect, it } from 'vitest'
import { DRAWING_KIND_VALUES } from '@/engine/drawing/index.js'
import {
  applyKlcIconToSvgElement,
  createKlcIconSvgElement,
  getKlcIconSpec,
  KLC_ALL_ICON_SPECS,
  KLC_ICON_SPECS,
  type KlcCircleNode,
  type KlcMotionFx,
  type KlcPathNode,
  renderKlcIconSvgString,
  requireKlcIconSpec,
  resolveKlcGridStrokeWidth,
} from '../index.js'

/** Mach 锥家族：两条激波线必须是波前圆环的精确外公切线。 */
const MACH_CONE_ICON_IDS: readonly string[] = [
  'sonic',
  'supersonic',
  'golden-sonic',
  'golden-supersonic',
]

/** 从首条 path 的 `d` 中解出全部 `M x y L x y` 线段；家族内每段都从鼻点出发。 */
function parseRaySegments(d: string): Array<{ from: [number, number]; to: [number, number] }> {
  const pattern = /M(-?[\d.]+) (-?[\d.]+)L(-?[\d.]+) (-?[\d.]+)/g
  return [...d.matchAll(pattern)].map((match) => ({
    from: [Number(match[1]), Number(match[2])],
    to: [Number(match[3]), Number(match[4])],
  }))
}

/** 必须显式指定局部视口锚点 (ox, oy) 的旋转/缩放动效，杜绝绕画布中心公转。 */
const EXPLICIT_ORIGIN_FX: ReadonlySet<KlcMotionFx> = new Set([
  'node',
  'dot',
  'lid',
  'bin',
  'bell-dome',
  'bell-clapper',
  'badge-pop',
  'gear',
  'gear-core',
  'eye-shell',
  'eye-pupil',
  'write',
  'cursor-tap',
  'arc-ccw',
  'arc-cw',
  'twinkle',
  'turn-90',
  'spin-180',
  'sweep',
  'spin',
])

describe('KCQ Hairline Precision 图标系统契约', () => {
  it('所有注册图标 ID 唯一且覆盖全部八大语义域与全部内置绘图工具', () => {
    const ids = KLC_ALL_ICON_SPECS.map((spec) => spec.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(ids.length).toBeGreaterThanOrEqual(190)

    const categories = new Set(KLC_ALL_ICON_SPECS.map((spec) => spec.category))
    expect([...categories].sort()).toEqual([
      'actions',
      'chart',
      'dev',
      'drawing',
      'navigation',
      'rail',
      'status',
      'toolbar',
    ])

    for (const kind of DRAWING_KIND_VALUES) {
      const spec = getKlcIconSpec(kind)
      expect(spec, `缺少 DrawingKind 图标: ${kind}`).toBeDefined()
      expect(spec?.grid).toBe(24)
    }
  })

  it('全部图标遵循 12/18/24 原生网格、光学分级笔触与双色调归一契约', () => {
    for (const spec of KLC_ALL_ICON_SPECS) {
      expect([12, 18, 24]).toContain(spec.grid)
      expect(spec.nodes.length).toBeGreaterThan(0)
      const svg = renderKlcIconSvgString(spec, spec.grid)
      expect(svg).toContain(`viewBox="0 0 ${spec.grid} ${spec.grid}"`)
      expect(svg).toContain(`stroke-width="${resolveKlcGridStrokeWidth(spec.grid)}"`)
      const presentationClass =
        spec.presentation === 'neutral'
          ? 'klc-icon--mono klc-icon--static'
          : `klc-icon--a-${spec.accent}`
      expect(svg).toContain(`class="klc-icon klc-icon--${spec.grid} ${presentationClass}"`)
      expect(svg).not.toMatch(/klc-ic-[sf]-(blue|cyan|gold|violet|indigo)\b/)
    }
  })

  it.each(['chevron-micro-right', 'chevron-down', 'chevron-up', 'chevron-left', 'chevron-right'])(
    '%s 是中性静态指示图标',
    (id) => {
      const spec = requireKlcIconSpec(id)
      expect(spec.presentation).toBe('neutral')
      const svg = renderKlcIconSvgString(spec, spec.grid)
      expect(svg).toContain('klc-icon--mono klc-icon--static')
      expect(svg).not.toContain('klc-icon--a-')
      expect(svg).not.toMatch(/klc-ic-(fx|s-)/)
    },
  )

  it('所有旋转/缩放动效节点均具备合法视口锚点且虚线不与 pathLength=1 冲突', () => {
    for (const spec of KLC_ALL_ICON_SPECS) {
      for (const node of spec.nodes) {
        if (node.fx && EXPLICIT_ORIGIN_FX.has(node.fx)) {
          expect(node.ox, `${spec.id} (${node.fx}) 缺少 ox`).toBeDefined()
          expect(node.oy, `${spec.id} (${node.fx}) 缺少 oy`).toBeDefined()
          expect(node.ox).toBeGreaterThanOrEqual(0)
          expect(node.ox).toBeLessThanOrEqual(spec.grid)
          expect(node.oy).toBeGreaterThanOrEqual(0)
          expect(node.oy).toBeLessThanOrEqual(spec.grid)
        }
        if (node.tag === 'g') {
          for (const child of node.children) {
            expect(child.dash && child.fx === 'draw', `${spec.id} 虚线不应使用 draw`).toBeFalsy()
            if (child.fx && EXPLICIT_ORIGIN_FX.has(child.fx)) {
              expect(child.ox, `${spec.id} 子节点 (${child.fx}) 缺少 ox`).toBeDefined()
              expect(child.oy, `${spec.id} 子节点 (${child.fx}) 缺少 oy`).toBeDefined()
            }
          }
        } else {
          expect(node.dash && node.fx === 'draw', `${spec.id} 虚线不应使用 draw`).toBeFalsy()
        }
      }
    }
  })

  it.each(MACH_CONE_ICON_IDS)('%s 的激波线与波前圆环精确外切', (id) => {
    const spec = requireKlcIconSpec(id)
    const path = spec.nodes.find((node): node is KlcPathNode => node.tag === 'path')
    if (!path) throw new Error(`${id} 缺少承载主结构的首条 path`)
    const rays = parseRaySegments(path.d)
    expect(rays).toHaveLength(2)
    const circles = spec.nodes.filter((node): node is KlcCircleNode => node.tag === 'circle')
    expect(circles.length).toBeGreaterThan(0)
    for (const circle of circles) {
      for (const ray of rays) {
        const dx = ray.to[0] - ray.from[0]
        const dy = ray.to[1] - ray.from[1]
        const length = Math.hypot(dx, dy)
        const vx = circle.cx - ray.from[0]
        const vy = circle.cy - ray.from[1]
        const distance = Math.abs(vx * (dy / length) - vy * (dx / length))
        const reach = (vx * dx + vy * dy) / (length * length)
        expect(
          Math.abs(distance - circle.r),
          `${id} 圆环 (${circle.cx},${circle.cy}) r=${circle.r} 与激波线未外切`,
        ).toBeLessThanOrEqual(0.02)
        expect(reach, `${id} 切点不在射线方向上`).toBeGreaterThan(0)
        expect(reach).toBeLessThan(1)
      }
    }
  })

  it('DOM 渲染器支持新建与原地差量切换图标规格', () => {
    const { document } = new JSDOM('<!doctype html><html><body></body></html>').window
    const eyeSpec = requireKlcIconSpec('eye')
    const eyeOffSpec = requireKlcIconSpec('eye-off')

    const svg = createKlcIconSvgElement(document, eyeSpec)
    expect(svg.getAttribute('viewBox')).toBe('0 0 18 18')
    expect(svg.querySelector('circle')).not.toBeNull()

    applyKlcIconToSvgElement(document, svg, eyeOffSpec)
    expect(svg.querySelector('circle')).toBeNull()
    expect(svg.querySelectorAll('path').length).toBeGreaterThanOrEqual(3)
  })

  it('未知图标查询在 getKlcIconSpec 返回 undefined，在 requireKlcIconSpec 抛出明确错误', () => {
    expect(getKlcIconSpec('non-existent-glyph')).toBeUndefined()
    expect(() => requireKlcIconSpec('non-existent-glyph')).toThrow(/non-existent-glyph/)
    expect(KLC_ICON_SPECS['trend-line'].id).toBe('trend-line')
  })
})
