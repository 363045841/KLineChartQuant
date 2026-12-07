/** 工具栏布局：每个种类恰好出现一次，一级大类与 section 都由注册表派生。 */

import { describe, expect, it } from 'vitest'
import { DRAWING_KIND_VALUES } from '../impl/drawingKindSpecs'
import { resolveDrawingToolbar } from '../impl/drawingToolbar'

describe('drawing toolbar', () => {
  it('places every drawing kind exactly once', () => {
    const groups = resolveDrawingToolbar()
    const kinds = groups.flatMap((group) =>
      group.sections.flatMap((section) => section.tools.map((tool) => tool.kind)),
    )
    expect(kinds.slice().sort()).toEqual([...DRAWING_KIND_VALUES].sort())
    expect(new Set(kinds).size).toBe(kinds.length)
  })

  it('keeps the big-group order and never emits an empty section', () => {
    const groups = resolveDrawingToolbar()
    expect(groups.map((group) => group.id)).toEqual([
      'lines',
      'fibonacci-gann',
      'patterns',
      'measure',
      'shapes',
      'annotations',
      'priceaction',
      'geometry',
      'stamps',
    ])
    expect(groups.every((group) => group.sections.length > 0)).toBe(true)
    expect(
      groups.every((group) => group.sections.every((section) => section.tools.length > 0)),
    ).toBe(true)
  })
})
