import type { ReadonlySignal } from '@/foundation/reactivity/signal.js'
import type { DrawingObject } from '../types.js'

export interface DrawingDocumentSnapshot {
  readonly drawings: ReadonlyArray<DrawingObject>
  readonly selectedIds: ReadonlyArray<string>
}

export interface DrawingHistoryDocumentPort {
  snapshot(): DrawingDocumentSnapshot
  onDrawingsChanged(listener: () => void): () => void
  restoreSnapshot(drawings: ReadonlyArray<DrawingObject>, selectedIds: ReadonlyArray<string>): void
}

export interface DrawingHistoryPort {
  readonly canUndo: ReadonlySignal<boolean>
  readonly canRedo: ReadonlySignal<boolean>
  /** 当前是否处于实时预览事务；预览中不记录历史，撤销/重做被冻结。 */
  isPreviewing(): boolean
  /** 以当前文档为基线开启预览事务；同一时间只允许一个。 */
  beginPreview(): void
  /** 把预览期间的改动合并成一条历史并结束事务。 */
  commitPreview(): void
  /** 恢复到预览开始前的快照并结束事务，不写历史。 */
  cancelPreview(): void
  run<T>(action: () => T): T
  undo(): boolean
  redo(): boolean
  reset(): void
  dispose(): void
}
