/** 绘图工具图标完整性与 KCQ Hairline Precision 几何契约测试。 */

import { DRAWING_KIND_VALUES } from '@363045841yyt/klinechart-core/engine/drawing'
import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import {
  DRAWING_TOOL_ICON_SPECS,
  DRAWING_TOOL_ICONS,
  type DrawingIconSpec,
} from './drawingToolIcons.js'

describe('drawing tool icons (KCQ Hairline Precision)', () => {
  it('每个绘图种类都有 24×24 原生 1:1 图标与结构路径', () => {
    expect(Object.keys(DRAWING_TOOL_ICONS).sort()).toEqual([...DRAWING_KIND_VALUES].sort())

    for (const kind of DRAWING_KIND_VALUES) {
      const spec: DrawingIconSpec = DRAWING_TOOL_ICON_SPECS[kind]
      const allPaths = [...spec.paths, ...(spec.dashedPaths ?? [])]
      expect(allPaths.length, `${kind} 至少包含一条结构路径`).toBeGreaterThan(0)
      expect(allPaths.every((d) => d.startsWith('M'))).toBe(true)
      for (const dot of spec.dots ?? []) {
        expect(Number.isFinite(dot.cx)).toBe(true)
        expect(Number.isFinite(dot.cy)).toBe(true)
        expect(dot.r).toBeGreaterThan(0)
      }
    }
  })

  it('渲染 1.5px 光学主笔触、原生 24×24 视口并透传宿主类名', () => {
    const wrapper = mount(DRAWING_TOOL_ICONS['gann-box'], {
      attrs: { class: 'tool-icon' },
    })
    try {
      const svg = wrapper.get('svg')
      expect(svg.attributes('viewBox')).toBe('0 0 24 24')
      expect(svg.attributes('stroke-width')).toBe('1.5')
      expect(svg.attributes('fill')).toBe('none')
      expect(svg.classes()).toContain('klc-icon')
      expect(svg.classes()).toContain('klc-icon--24')
      expect(svg.classes()).toContain('tool-icon')
    } finally {
      wrapper.unmount()
    }
  })

  it('趋势线采用真透明空心圆环锚点、精确百分比圆心锚点与归一化笔迹编排', () => {
    const spec = DRAWING_TOOL_ICON_SPECS['trend-line']
    expect(spec.dots).toHaveLength(2)
    expect(spec.dots?.every((dot) => dot.hollow)).toBe(true)

    const wrapper = mount(DRAWING_TOOL_ICONS['trend-line'])
    try {
      const circles = wrapper.findAll('circle')
      expect(circles).toHaveLength(2)
      expect(circles.every((c) => c.attributes('fill') === undefined)).toBe(true)
      expect(circles.every((c) => c.classes().includes('klc-ic-fx-node'))).toBe(true)
      expect(circles[0].attributes('style')).toContain('--klc-ox:')

      const primaryPath = wrapper.get('path')
      expect(primaryPath.attributes('pathLength')).toBe('1')
      expect(primaryPath.classes()).toContain('klc-ic-fx-draw')
    } finally {
      wrapper.unmount()
    }
  })

  it('回归趋势与平滑顶底保留精确几何区分度', () => {
    const regSpec = DRAWING_TOOL_ICON_SPECS['regression-channel']
    expect(regSpec.paths).toHaveLength(2)
    expect(regSpec.dashedPaths).toHaveLength(1)

    const flatSpec = DRAWING_TOOL_ICON_SPECS['flat-line']
    expect(flatSpec.paths).toHaveLength(2)
    expect(flatSpec.dots).toHaveLength(4)
  })
})
