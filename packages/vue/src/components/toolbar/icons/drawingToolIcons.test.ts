/** 绘图工具图标完整性：每个种类都有图标，自绘图标只含纯 path。 */

import type { DrawingGroupId, DrawingKind } from '@363045841yyt/klinechart-core/engine/drawing'
import { DRAWING_KIND_VALUES } from '@363045841yyt/klinechart-core/engine/drawing'
import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import {
  DRAWING_GROUP_ICONS,
  DRAWING_TOOL_ICON_PATHS,
  DRAWING_TOOL_ICONS,
} from './drawingToolIcons.js'

const CUSTOM_KINDS = [
  'gann-box',
  'gann-fan',
  'gann-square',
  'elliott-impulse',
  'elliott-correction',
  'xabcd',
  'abcd',
  'head-shoulders',
  'gartley',
  'bat',
  'butterfly',
  'crab',
  'shark',
  'cypher',
] as const satisfies readonly DrawingKind[]

const GROUPS = [
  'lines',
  'channels',
  'annotations',
  'shapes',
  'gann',
  'patterns',
] as const satisfies readonly DrawingGroupId[]

describe('drawing tool icons', () => {
  it('每个绘图种类都有图标', () => {
    expect(Object.keys(DRAWING_TOOL_ICONS).sort()).toEqual([...DRAWING_KIND_VALUES].sort())
  })

  it('每个绘图分组都有图标', () => {
    expect(Object.keys(DRAWING_GROUP_ICONS).sort()).toEqual([...GROUPS].sort())
  })

  it.each(CUSTOM_KINDS)('%s 使用非空纯 path 图标', (kind) => {
    const paths = DRAWING_TOOL_ICON_PATHS[kind]
    expect(paths.length).toBeGreaterThan(0)
    expect(paths.every((d) => d.startsWith('M'))).toBe(true)
  })

  it('自绘图标只渲染 path，并透传工具类名', () => {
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
})
