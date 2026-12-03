/** 绘图工具 ID 的收窄：工具 ID 直接等于图元种类，交互模式没有图元种类与锚点。 */
import type { DrawingKind } from '../../types.js'
import type { DrawingToolId } from '../types.js'
import { BOX_SELECT_DRAWING_TOOL_ID, CURSOR_DRAWING_TOOL_ID } from '../types.js'

export type { DrawingToolId } from '../types.js'

/**
 * 是否为可放置的绘图工具。
 *
 * 工具 ID 与种类同名，因此这里只做类型收窄，没有映射表；
 * `cursor` / `box-select` 只是交互模式，不产生锚点也不创建图元。
 */
export function isDrawingToolId(toolId: DrawingToolId): toolId is DrawingKind {
  return toolId !== CURSOR_DRAWING_TOOL_ID && toolId !== BOX_SELECT_DRAWING_TOOL_ID
}
