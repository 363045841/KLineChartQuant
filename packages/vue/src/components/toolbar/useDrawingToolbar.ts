/** 绘图工具栏选择模型：布局与分组记忆都来自 Core，组件不保存副本。 */
import type {
  DrawingToolbarGroup,
  DrawingToolbarGroupId,
  DrawingToolbarTool,
  DrawingToolId,
} from '@363045841yyt/klinechart-core/engine/drawing'
import { resolveDrawingToolbar } from '@363045841yyt/klinechart-core/engine/drawing'
import type { Component, Ref } from 'vue'
import { RANGE_SELECT_UI_TOOL_ID } from './toolbarToolIds.js'

/** 工具栏工具 id：绘图工具或 UI 固定工具。 */
export type ToolbarToolId = DrawingToolId | typeof RANGE_SELECT_UI_TOOL_ID

/** 工具栏选项：菜单与磁吸/删除组共用。 */
export interface ToolbarOption<T extends string = string> {
  readonly id: T
  readonly title: string
  readonly icon: Component
}

/** 一级按钮：UI 固定工具或绘图大类。 */
export type ToolbarToolEntry = {
  kind: 'tool'
  id: ToolbarToolId
  title: string
  icon: Component
}
export type DrawingGroupEntry = { kind: 'drawing-group'; group: DrawingToolbarGroup }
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
 * 组的主工具：active 属于该组时用 active；否则用 Core 保存的分组记忆；最后回落到首个工具。
 *
 * @param group core 绘图大类
 * @param activeToolId 宿主当前绘制的工具 id
 * @param groupMemory Core 保存的非当前分组记忆
 * @returns 主按钮代表、菜单勾选与点击激活共用的工具
 */
export function primaryDrawingTool(
  group: DrawingToolbarGroup,
  activeToolId: string,
  groupMemory: Readonly<Partial<Record<DrawingToolbarGroupId, DrawingToolId>>>,
): DrawingToolbarTool {
  const tools = drawingGroupTools(group)
  return (
    tools.find((tool) => tool.kind === activeToolId) ??
    tools.find((tool) => tool.kind === groupMemory[group.id]) ??
    tools[0]
  )
}

/**
 * 创建绘图工具栏选择模型。
 *
 * @param activeToolId 宿主当前绘图工具
 * @param groupMemory Core 保存的分组记忆；当前组由 activeToolId 表达
 * @returns core 布局与组主工具投影
 */
export function useDrawingToolbar(
  activeToolId: Readonly<Ref<DrawingToolId>>,
  groupMemory: Readonly<Ref<Readonly<Partial<Record<DrawingToolbarGroupId, DrawingToolId>>>>>,
) {
  const groups = resolveDrawingToolbar()

  return {
    groups,
    primaryTool(group: DrawingToolbarGroup) {
      return primaryDrawingTool(group, activeToolId.value, groupMemory.value)
    },
  }
}
