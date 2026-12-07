import { JSDOM } from 'jsdom'
import { describe, expect, it } from 'vitest'
import { DRAWING_KIND_VALUES } from '@/engine/drawing/index.js'
import {
  applyKlcIconToSvgElement,
  createKlcIconSvgElement,
  getKlcIconSpec,
  KLC_ALL_ICON_SPECS,
  KLC_ICON_SPECS,
  type KlcMotionFx,
  renderKlcIconSvgString,
  requireKlcIconSpec,
  resolveKlcGridStrokeWidth,
} from '../index.js'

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
      expect(svg).toContain(`class="klc-icon klc-icon--${spec.grid} klc-icon--a-${spec.accent}"`)
      expect(svg).not.toMatch(/klc-ic-[sf]-(blue|cyan|gold|violet|indigo)\b/)
    }
  })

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
