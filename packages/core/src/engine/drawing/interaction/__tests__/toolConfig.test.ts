/** 验证工具 ID 与图元种类同源：只有 cursor/box-select 是交互模式。 */
import { describe, expect, it } from 'vitest'
import { DRAWING_KIND_VALUES } from '../../model/impl/drawingKindSpecs'
import { isDrawingToolId } from '../impl/toolConfig'
import { BOX_SELECT_DRAWING_TOOL_ID, CURSOR_DRAWING_TOOL_ID } from '../types'
import type { DrawingToolId } from '../types'

describe('toolConfig', () => {
  it('每个图元种类都是可放置工具', () => {
    for (const kind of DRAWING_KIND_VALUES) {
      expect(isDrawingToolId(kind)).toBe(true)
    }
  })

  it('交互模式不是可放置工具', () => {
    const modes: DrawingToolId[] = [CURSOR_DRAWING_TOOL_ID, BOX_SELECT_DRAWING_TOOL_ID]
    for (const mode of modes) {
      expect(isDrawingToolId(mode)).toBe(false)
    }
  })
})
