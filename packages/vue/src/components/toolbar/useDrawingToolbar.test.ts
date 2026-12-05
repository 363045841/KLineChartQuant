/** 选择模型：active → 组历史 → 首个工具；active 离开组时记录历史。 */

import {
  type DrawingToolbarGroup,
  type DrawingToolbarGroupId,
  resolveDrawingToolbar,
} from '@363045841yyt/klinechart-core/engine/drawing'
import { effectScope, nextTick, ref } from 'vue'
import { describe, expect, it } from 'vitest'
import { primaryDrawingTool, useDrawingToolbar } from './useDrawingToolbar.js'

const GROUPS = resolveDrawingToolbar()

/**
 * 取指定一级大类；布局由 core 保证存在，缺失说明工具栏契约被破坏。
 *
 * @param id 一级大类 id
 * @returns 对应的大类
 */
function requireGroup(id: DrawingToolbarGroupId): DrawingToolbarGroup {
  const group = GROUPS.find((item) => item.id === id)
  if (!group) throw new Error(`Missing drawing toolbar group: ${id}`)
  return group
}

const lines = requireGroup('lines')
const measure = requireGroup('measure')

describe('useDrawingToolbar', () => {
  it.each([
    ['active 在组内时用 active', lines, 'trend-line', {}, 'trend-line'],
    ['active 在组外时用历史', lines, 'position', { lines: 'horizontal-line' }, 'horizontal-line'],
    ['没有历史时退回首个工具', lines, 'position', {}, 'trend-line'],
    ['历史不属于该组时退回首个工具', lines, 'position', { lines: 'position' }, 'trend-line'],
    ['active 属于测量组时用 active', measure, 'position', {}, 'position'],
  ] as const)('%s', (_name, group, active, history, expected) => {
    expect(primaryDrawingTool(group, active, history).kind).toBe(expected)
  })

  it('active 离开组时记录历史，主工具优先 active', async () => {
    const scope = effectScope()
    const active = ref('trend-line')
    const model = scope.run(() => useDrawingToolbar(active))
    if (!model) throw new Error('Failed to create drawing toolbar model')
    try {
      expect(model.primaryTool(lines).kind).toBe('trend-line')

      active.value = 'horizontal-line'
      await nextTick()
      expect(model.primaryTool(lines).kind).toBe('horizontal-line')

      active.value = 'position'
      await nextTick()
      expect(model.primaryTool(lines).kind).toBe('horizontal-line')
      expect(model.primaryTool(measure).kind).toBe('position')
    } finally {
      scope.stop()
    }
  })
})
