/**
 * 绘图工具栏布局：一级大类 → section → 工具。
 *
 * 分组身份、标题与顺序只在这里维护；工具归属由 DrawingType.group 指向 section，
 * 渲染层只按 id 绑定图标，不再维护第二份标题表。
 */

import { BUILTIN_DRAWING_TYPES } from '../../shape/registry.js'
import type { DrawingGroupId } from '../../shape/types.js'
import type { DrawingKind } from '../../types.js'

/** 目录内可持久化的工具：内置图元种类与两个交互模式。 */
const DURABLE_DRAWING_TOOLS: ReadonlySet<string> = new Set([
  'cursor',
  'box-select',
  ...BUILTIN_DRAWING_TYPES.map((type) => type.kind),
])

/** 持久化数据校验入口；未知工具在存储边界被拒绝。 */
export function isDurableDrawingTool(
  value: string,
): value is DrawingKind | 'cursor' | 'box-select' {
  return DURABLE_DRAWING_TOOLS.has(value)
}

/** 工具栏一级大类。 */
export type DrawingToolbarGroupId =
  | 'lines'
  | 'fibonacci-gann'
  | 'patterns'
  | 'measure'
  | 'shapes'
  | 'annotations'
  | 'priceaction'
  | 'geometry'
  | 'stamps'

/** 工具栏里的一个工具。 */
export interface DrawingToolbarTool {
  readonly kind: DrawingKind
  readonly label: string
}

/** 工具栏大类里的一个 section。 */
export interface DrawingToolbarSection {
  readonly id: DrawingGroupId
  readonly title: string
  readonly tools: readonly DrawingToolbarTool[]
}

/** 一级大类；展开菜单按 section 渲染分组标题。 */
export interface DrawingToolbarGroup {
  readonly id: DrawingToolbarGroupId
  readonly title: string
  readonly sections: readonly DrawingToolbarSection[]
}

/** 分组目录：唯一声明一级菜单、section 的标题与归属。 */
export const DRAWING_TOOLBAR_CATALOG: ReadonlyArray<{
  readonly id: DrawingToolbarGroupId
  readonly title: string
  readonly sections: ReadonlyArray<{ readonly id: DrawingGroupId; readonly title: string }>
}> = Object.freeze([
  {
    id: 'lines',
    title: '线条',
    sections: [
      { id: 'lines', title: '线条' },
      { id: 'channels', title: '通道' },
      { id: 'arrows', title: '箭头' },
      { id: 'pitchforks', title: '叉线' },
    ],
  },
  {
    id: 'fibonacci-gann',
    title: '斐波那契与江恩',
    sections: [
      { id: 'fibonacci', title: '斐波那契' },
      { id: 'gann', title: '江恩' },
    ],
  },
  {
    id: 'patterns',
    title: '形态',
    sections: [
      { id: 'patterns', title: '基础形态' },
      { id: 'elliott', title: '艾略特' },
      { id: 'harmonics', title: '谐波' },
    ],
  },
  {
    id: 'measure',
    title: '测量',
    sections: [{ id: 'measure', title: '测量' }],
  },
  {
    id: 'shapes',
    title: '形状',
    sections: [{ id: 'shapes', title: '几何形状' }],
  },
  {
    id: 'annotations',
    title: '标注',
    sections: [{ id: 'annotations', title: '标注' }],
  },
  {
    id: 'priceaction',
    title: '价格行为',
    sections: [{ id: 'priceaction', title: '价格行为' }],
  },
  {
    id: 'geometry',
    title: '几何',
    sections: [{ id: 'geometry', title: '几何' }],
  },
  {
    id: 'stamps',
    title: '标记',
    sections: [{ id: 'stamps', title: '标记' }],
  },
])

/**
 * 解析工具栏布局：空 section / 空大类直接丢弃。
 *
 * @returns 一级大类及其 section 与工具
 */
export function resolveDrawingToolbar(): readonly DrawingToolbarGroup[] {
  return DRAWING_TOOLBAR_CATALOG.map((group) => ({
    id: group.id,
    title: group.title,
    sections: group.sections.flatMap((section) => {
      const tools = BUILTIN_DRAWING_TYPES.filter((type) => type.group === section.id).map(
        (type) => ({ kind: type.kind, label: type.label }),
      )
      return tools.length === 0 ? [] : [{ id: section.id, title: section.title, tools }]
    }),
  })).filter((group) => group.sections.length > 0)
}

/** 一级大类的标题；渲染层不再维护第二份。 */
export function drawingToolbarGroupTitle(id: DrawingToolbarGroupId): string {
  const group = DRAWING_TOOLBAR_CATALOG.find((candidate) => candidate.id === id)
  if (!group) throw new Error(`Unknown drawing toolbar group '${id}'.`)
  return group.title
}
