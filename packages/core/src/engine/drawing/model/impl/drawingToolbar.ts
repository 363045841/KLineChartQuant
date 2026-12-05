/**
 * 绘图工具栏布局：大类 → section → 工具。
 *
 * 工具归属由 `DrawingType.group`（section）声明，section 到工具栏大类的映射只在这里维护；
 * 工具顺序沿用注册表顺序，Vue 只负责标题与图标，不再维护第二份工具清单。
 */

import { BUILTIN_DRAWING_TYPES } from '../../shape/registry.js'
import type { DrawingGroupId } from '../../shape/types.js'
import type { DrawingKind } from '../../types.js'

/** 工具栏一级大类。 */
export type DrawingToolbarGroupId = 'lines' | 'fibonacci-gann' | 'patterns' | 'measure' | 'shapes'

/** 工具栏里的一个工具。 */
export interface DrawingToolbarTool {
  readonly kind: DrawingKind
  readonly label: string
}

/** 工具栏大类里的一个 section。 */
export interface DrawingToolbarSection {
  readonly id: DrawingGroupId
  readonly tools: readonly DrawingToolbarTool[]
}

/** 工具栏一级大类；展开菜单按 section 渲染分组标题。 */
export interface DrawingToolbarGroup {
  readonly id: DrawingToolbarGroupId
  readonly sections: readonly DrawingToolbarSection[]
}

interface ToolbarGroupLayout {
  readonly id: DrawingToolbarGroupId
  readonly sections: readonly DrawingGroupId[]
}

/** 一级大类到 section 的唯一映射；顺序即工具栏顺序。 */
const TOOLBAR_LAYOUT: readonly ToolbarGroupLayout[] = [
  { id: 'lines', sections: ['lines', 'channels'] },
  { id: 'fibonacci-gann', sections: ['fibonacci', 'gann'] },
  { id: 'patterns', sections: ['patterns', 'elliott', 'harmonics'] },
  { id: 'measure', sections: ['measure'] },
  { id: 'shapes', sections: ['shapes', 'annotations'] },
]

/**
 * 解析工具栏布局：按 section 从注册表取工具，空 section / 空大类直接丢弃。
 *
 * @returns 一级大类及其 section 与工具
 */
export function resolveDrawingToolbar(): readonly DrawingToolbarGroup[] {
  return TOOLBAR_LAYOUT.map((group) => ({
    id: group.id,
    sections: group.sections.flatMap((section) => {
      const tools = BUILTIN_DRAWING_TYPES.filter((type) => type.group === section).map((type) => ({
        kind: type.kind,
        label: type.label,
      }))
      return tools.length === 0 ? [] : [{ id: section, tools }]
    }),
  })).filter((group) => group.sections.length > 0)
}
