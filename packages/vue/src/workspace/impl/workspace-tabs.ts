/**
 * 窗口工作区的纯领域模型：标签页集合、顺序、身份与标题。
 *
 * 这里只记录标签身份与标题品种；稳定标签 ID 同时用作布局归档的持有者身份。
 * 指标、窗格、绘图与视口只由 Core Layout 保存，不在标签存储中重复持有。
 */
import { generateUUID } from '@363045841yyt/klinechart-core'
import type { SymbolSpec } from '@363045841yyt/klinechart-core'

import { isSymbolSpec, type WorkspaceTab } from '../types.js'

/** 空标签页的标题；由 `tabLabelForSpec` 统一输出。 */
const DEFAULT_TAB_LABEL = '新图表'

/**
 * 由品种描述派生标签标题，形如 `600519 · 贵州茅台`。
 *
 * @param spec 图表当前品种；空标签页为 null
 */
export function tabLabelForSpec(spec: SymbolSpec | null): string {
  if (!spec) return DEFAULT_TAB_LABEL
  // 部分数据源用代码充当名称，拼起来会得到 `BTCUSDT · BTCUSDT`，此时只显示代码。
  const { symbol } = spec.instrument
  const name = spec.instrument.name
  return name && name !== symbol ? `${symbol} · ${name}` : symbol
}

/** 拖拽插入位置：相对目标标签的前或后。 */
export type TabPlacement = 'before' | 'after'

/** 插入落点：目标标签 + 前/后，用于画指示线与接管定位。 */
export interface TabDropTarget {
  readonly id: string
  readonly placement: TabPlacement
}

/**
 * 调整标签顺序。
 *
 * 顺序的唯一真相是标签数组；这里只做纯位置计算，无变化时返回入参本身，
 * 调用方据此跳过落盘。
 *
 * @param tabs 当前标签列表
 * @param tabId 被移动的标签
 * @param targetId 落点标签
 * @param placement 插在落点标签之前还是之后
 */
export function reorderTabs(
  tabs: ReadonlyArray<WorkspaceTab>,
  tabId: string,
  targetId: string,
  placement: TabPlacement,
): ReadonlyArray<WorkspaceTab> {
  if (tabId === targetId) return tabs
  const from = tabs.findIndex((tab) => tab.id === tabId)
  if (from < 0 || !tabs.some((tab) => tab.id === targetId)) return tabs
  const next = [...tabs]
  const [moved] = next.splice(from, 1)
  const insertAt = next.findIndex((tab) => tab.id === targetId)
  next.splice(placement === 'after' ? insertAt + 1 : insertAt, 0, moved!)
  // 位置没变时返回入参本身，调用方据此跳过落盘。
  return next.every((tab, index) => tab.id === tabs[index]!.id) ? tabs : next
}

/** 一个工作区的标签页集合；移交完毕时允许空集合，活动身份为空字符串。 */
export interface WorkspaceTabs {
  readonly tabs: ReadonlyArray<WorkspaceTab>
  readonly activeTabId: string
}

/**
 * 把一条落盘记录归一成标签；身份不成立时返回 null。
 *
 * 品种规格不成立时只把 spec 归零、保留标签身份：标签 ID 同时是布局归档的持有者，
 * 丢掉整条记录会连带丢用户的图表与指标。
 */
function toWorkspaceTab(value: unknown): WorkspaceTab | null {
  if (typeof value !== 'object' || value === null) return null
  const tab = value as Record<string, unknown>
  if (typeof tab.id !== 'string' || tab.id.length === 0) return null
  return { id: tab.id, spec: isSymbolSpec(tab.spec) ? tab.spec : null }
}

/** 生成一个空标签页（新建图表）；ID 走 core 的 UUID 生成器，非安全上下文同样可用。 */
export function createBlankTab(): WorkspaceTab {
  return { id: generateUUID(), spec: null }
}

/**
 * 校验标签页集合；空集合保留为移交完成的记录，不能当成不存在而复活旧标签。
 *
 * @param value 待校验数据
 * @returns 规范化后的集合；结构不成立时返回 null
 */
export function readWorkspaceTabs(value: unknown): WorkspaceTabs | null {
  if (typeof value !== 'object' || value === null) return null
  const record = value as Record<string, unknown>
  if (!Array.isArray(record.tabs)) return null
  const tabs: WorkspaceTab[] = []
  for (const item of record.tabs) {
    const tab = toWorkspaceTab(item)
    if (!tab) return null
    tabs.push(tab)
  }
  if (tabs.length === 0) return { tabs, activeTabId: '' }
  const activeTabId =
    typeof record.activeTabId === 'string' && tabs.some((tab) => tab.id === record.activeTabId)
      ? record.activeTabId
      : tabs[0]!.id
  return { tabs, activeTabId }
}

export type { WorkspaceTab }
