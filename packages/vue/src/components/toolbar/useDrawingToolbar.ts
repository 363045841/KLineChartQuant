/**
 * 绘图工具栏选择模型：展示类型、纯投影和唯一的历史缓存都在这里。
 *
 * active 只来自宿主；历史只在 active 离开组时记录，不参与当前工具判定。
 */

import {
  type DrawingToolbarGroup,
  type DrawingToolbarGroupId,
  type DrawingToolbarTool,
  resolveDrawingToolbar,
} from '@363045841yyt/klinechart-core/engine/drawing'
import { type Component, type Ref, ref, watch } from 'vue'

/** 工具栏叶子按钮的通用展示字段；id 由调用方收窄。 */
export interface ToolbarOption<TId extends string = string> {
  readonly id: TId
  readonly title: string
  readonly icon: Component
}

/** 一级按钮里的固定 UI 工具：光标、框选、区间选择。 */
export interface ToolbarToolEntry extends ToolbarOption {
  readonly kind: 'tool'
}

/** 绘图大类：布局与工具来自 core，组本身不持有 id、标题或图标。 */
export interface DrawingGroupEntry {
  readonly kind: 'drawing-group'
  readonly group: DrawingToolbarGroup
}

/** 一级按钮：UI 固定工具或绘图大类。 */
export type ToolbarEntry = ToolbarToolEntry | DrawingGroupEntry

/**
 * 组内全部工具：按 section 顺序展开。
 *
 * @param group core 绘图大类
 * @returns 该组的工具列表
 */
export function drawingGroupTools(group: DrawingToolbarGroup): readonly DrawingToolbarTool[] {
  return group.sections.flatMap((section) => section.tools)
}

/**
 * 组的主工具：active 属于该组时用 active；否则用组历史；最后回落到首个工具。
 *
 * core 保证每个大类至少有一个工具，因此 `tools[0]` 是有效缺省值。
 *
 * @param group core 绘图大类
 * @param activeToolId 宿主当前绘制的工具 id
 * @param lastToolByGroup 每个大类最近一次 active 的工具
 * @returns 主按钮代表、菜单勾选与点击激活共用的工具
 */
export function primaryDrawingTool(
  group: DrawingToolbarGroup,
  activeToolId: string,
  lastToolByGroup: Readonly<Partial<Record<DrawingToolbarGroupId, string>>>,
): DrawingToolbarTool {
  const tools = drawingGroupTools(group)
  return (
    tools.find((tool) => tool.kind === activeToolId) ??
    tools.find((tool) => tool.kind === lastToolByGroup[group.id]) ??
    tools[0]
  )
}

/**
 * 创建绘图工具栏选择模型。
 *
 * @param activeToolId 宿主当前绘图工具；组件不保存本地副本
 * @returns core 布局与组主工具投影
 */
export function useDrawingToolbar(activeToolId: Readonly<Ref<string>>) {
  const groups = resolveDrawingToolbar()
  const groupByTool = new Map<string, DrawingToolbarGroupId>(
    groups.flatMap((group) =>
      drawingGroupTools(group).map((tool) => [tool.kind, group.id] as const),
    ),
  )
  const lastToolByGroup = ref<Partial<Record<DrawingToolbarGroupId, string>>>({})

  // active 每次离开某组时记录上一个工具；sync 保证同一 tick 内连续切换也能留下最后一项。
  watch(
    activeToolId,
    (_next, previous) => {
      if (!previous) return
      const groupId = groupByTool.get(previous)
      if (groupId) lastToolByGroup.value[groupId] = previous
    },
    { flush: 'sync' },
  )

  return {
    groups,
    primaryTool(group: DrawingToolbarGroup) {
      return primaryDrawingTool(group, activeToolId.value, lastToolByGroup.value)
    },
  }
}
