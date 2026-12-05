/** 绘图工具图标完整性：每个种类都有图标，自绘图标只含 path 与端点圆。 */

import type { DrawingToolbarGroupId } from '@363045841yyt/klinechart-core/engine/drawing'
import { DRAWING_KIND_VALUES } from '@363045841yyt/klinechart-core/engine/drawing'
import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import {
  DRAWING_GROUP_ICONS,
  DRAWING_TOOL_ICON_SPECS,
  DRAWING_TOOL_ICONS,
  type DrawingIconSpec,
} from './drawingToolIcons.js'

/** 自绘图标清单由 spec 派生，新增图标不会被测试漏掉。 */
const CUSTOM_KINDS = DRAWING_KIND_VALUES.filter(
  (kind): kind is keyof typeof DRAWING_TOOL_ICON_SPECS => kind in DRAWING_TOOL_ICON_SPECS,
)

const GROUPS = [
  'lines',
  'fibonacci-gann',
  'patterns',
  'measure',
  'shapes',
] as const satisfies readonly DrawingToolbarGroupId[]

describe('drawing tool icons', () => {
  it('每个绘图种类都有图标', () => {
    expect(Object.keys(DRAWING_TOOL_ICONS).sort()).toEqual([...DRAWING_KIND_VALUES].sort())
  })

  it('每个绘图分组都有图标', () => {
    expect(Object.keys(DRAWING_GROUP_ICONS).sort()).toEqual([...GROUPS].sort())
  })

  it.each(CUSTOM_KINDS)('%s 使用 path + 可选端点圆', (kind) => {
    const spec: DrawingIconSpec = DRAWING_TOOL_ICON_SPECS[kind]
    expect(spec.paths.length).toBeGreaterThan(0)
    expect(spec.paths.every((d) => d.startsWith('M'))).toBe(true)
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
})
