// KQ 会话文档：Pi 不维护会话标题与最近活动时间，这两项作为会话文档由官方持久化。
import { defineDoc } from '@earendil-works/pi-durable'

/** 会话标题状态：未命名、自动生成与用户手动命名；来源决定自动标题能否被覆盖。 */
export type KqSessionTitle =
  | { kind: 'untitled' }
  | { kind: 'auto'; text: string }
  | { kind: 'manual'; text: string }

/** 会话目录元数据；fork 会复制当前值，使分支继承标题与时间。 */
export type KqSessionDocState = {
  title: KqSessionTitle
  updatedAt: number
}

export const KqSessionDoc = defineDoc<KqSessionDocState>({
  kind: 'kq.session',
  version: 2,
  scope: 'conversation',
  history: 'latest',
  fork: 'current',
  initial: () => ({ title: { kind: 'untitled' }, updatedAt: 0 }),
  /**
   * 把 v1 的字符串标题迁移为 manual 状态，保留已发布用户的标题不被自动覆盖。
   * @param value v1 文档内容。
   * @param fromVersion 持久化文档版本。
   * @returns v2 文档内容。
   */
  migrate(value, fromVersion) {
    if (fromVersion !== 1) throw new Error(`Unsupported KqSessionDoc version: ${fromVersion}`)
    if (typeof value.title !== 'string' || typeof value.updatedAt !== 'number') {
      throw new Error('Invalid KqSessionDoc v1 payload.')
    }
    const text = value.title.trim()
    return {
      title: text ? { kind: 'manual', text } : { kind: 'untitled' },
      updatedAt: value.updatedAt,
    }
  },
  // 文档字段很少，每次写入直接落完整快照，不做增量。
  checkpointWhen: () => true,
})

/**
 * 复制标题状态，避免把文档内部引用直接写入另一个文档。
 * @param title 标题状态。
 * @returns 新的标题状态对象。
 */
export function cloneSessionTitle(title: KqSessionTitle): KqSessionTitle {
  return title.kind === 'untitled' ? { kind: 'untitled' } : { kind: title.kind, text: title.text }
}
