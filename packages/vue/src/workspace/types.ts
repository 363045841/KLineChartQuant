/** 标签身份在工作区、布局和窗口移交之间共用。 */
import type { InstrumentDescriptor } from '@363045841yyt/klinechart-core/market-data'

export interface WorkspaceTabPresentation {
  readonly title?: string
  readonly instrument?: InstrumentDescriptor
}

export interface WorkspaceTab extends WorkspaceTabPresentation {
  readonly id: string
  /** 旧存档中尚可用于恢复图表的品种选择。新标签没有此字段。 */
  readonly spec?: unknown
}

/** 只校验标签身份，保留旧品种记录供图表恢复。 */
export function readWorkspaceTab(value: unknown): WorkspaceTab | null {
  if (typeof value !== 'object' || value === null || !('id' in value)) return null
  if (typeof value.id !== 'string' || !value.id.trim()) return null
  return 'spec' in value ? { id: value.id, spec: value.spec } : { id: value.id }
}
