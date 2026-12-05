/** 绘图工具图标完整性：每个种类都有图标，自绘图标只含描边 path、语义虚线与端点圆。 */

import { DRAWING_KIND_VALUES } from '@363045841yyt/klinechart-core/engine/drawing'
import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import {
  DRAWING_TOOL_ICON_SPECS,
  DRAWING_TOOL_ICONS,
  type DrawingIconSpec,
} from './drawingToolIcons.js'

/** 自绘图标清单由 spec 派生，新增图标不会被测试漏掉。 */
const CUSTOM_KINDS = DRAWING_KIND_VALUES.filter(
  (kind): kind is keyof typeof DRAWING_TOOL_ICON_SPECS => kind in DRAWING_TOOL_ICON_SPECS,
)

describe('drawing tool icons', () => {
  it('每个绘图种类都有图标', () => {
    expect(Object.keys(DRAWING_TOOL_ICONS).sort()).toEqual([...DRAWING_KIND_VALUES].sort())
  })

  it.each(CUSTOM_KINDS)('%s 使用描边 path、可选虚线 path 与端点圆', (kind) => {
    const spec: DrawingIconSpec = DRAWING_TOOL_ICON_SPECS[kind]
    const paths = [...spec.paths, ...(spec.dashedPaths ?? [])]
    expect(paths.length).toBeGreaterThan(0)
    expect(paths.every((d) => d.startsWith('M'))).toBe(true)
    for (const dot of spec.dots ?? []) {
      expect(Number.isFinite(dot.cx)).toBe(true)
      expect(Number.isFinite(dot.cy)).toBe(true)
      expect(dot.r).toBeGreaterThan(0)
    }
  })

  it('自绘图标只渲染 path 与端点圆，并透传工具类名', () => {
    const wrapper = mount(DRAWING_TOOL_ICONS['gann-box'], {
      attrs: { class: 'tool-icon' },
    })
    try {
      const svg = wrapper.get('svg')
      expect(svg.attributes('fill')).toBe('none')
      expect(svg.attributes('stroke')).toBe('currentColor')
      expect(svg.classes()).toContain('tool-icon')
      expect(wrapper.findAll('circle')).toHaveLength(0)
      expect(wrapper.findAll('path')).toHaveLength(3)
    } finally {
      wrapper.unmount()
    }
  })

  it('线条图标用实心圆标记端点', () => {
    const wrapper = mount(DRAWING_TOOL_ICONS['trend-line'], {
      attrs: { class: 'tool-icon' },
    })
    try {
      expect(wrapper.findAll('path')).toHaveLength(1)
      const circles = wrapper.findAll('circle')
      expect(circles).toHaveLength(2)
      expect(circles.every((circle) => circle.attributes('fill') === 'currentColor')).toBe(true)
      expect(circles.every((circle) => circle.attributes('stroke') === 'none')).toBe(true)
    } finally {
      wrapper.unmount()
    }
  })

  it('回归趋势用两条实线夹一条虚线，且不画端点圆', () => {
    const spec = DRAWING_TOOL_ICON_SPECS['regression-channel']
    expect(spec.paths).toHaveLength(2)
    expect(spec.dashedPaths).toEqual([DRAWING_TOOL_ICON_SPECS['trend-line'].paths[0]])
    expect(spec.dots ?? []).toHaveLength(0)

    const wrapper = mount(DRAWING_TOOL_ICONS['regression-channel'])
    try {
      expect(wrapper.findAll('path')).toHaveLength(3)
      expect(wrapper.findAll('circle')).toHaveLength(0)
      expect(wrapper.get('path[stroke-dasharray]').attributes('d')).toBe('M5 19L19 5')
    } finally {
      wrapper.unmount()
    }
  })

  it('平滑顶底的斜线与水平线各带两个端点圆', () => {
    const spec = DRAWING_TOOL_ICON_SPECS['flat-line']
    expect(spec.paths).toHaveLength(2)
    expect(spec.dashedPaths).toBeUndefined()
    expect(spec.dots).toHaveLength(4)

    const wrapper = mount(DRAWING_TOOL_ICONS['flat-line'])
    try {
      expect(wrapper.findAll('path')).toHaveLength(2)
      expect(wrapper.findAll('circle')).toHaveLength(4)
    } finally {
      wrapper.unmount()
    }
  })
})
