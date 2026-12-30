/**
 * 图表文档库定义：只认识当前文档结构。
 *
 * v2 使用独立库名，和旧 v1 文档库、更早的 v8 布局库完全隔离；
 * 旧数据只在存储边界做一次性迁移，运行时不认识旧形状。
 */
import type { DocumentKey } from '@/foundation/persistence/types.js'
import { ensureStore } from '@/foundation/persistence/migration/impl/database.js'
import type {
  DatabaseDefinition,
  StoreDefinition,
} from '@/foundation/persistence/migration/types.js'

/** 布局归档所在的 object store；迁移标记也按独立键写入同一 store。 */
export const LAYOUT_STORE_NAME = 'layouts'

const STORE: StoreDefinition = { name: LAYOUT_STORE_NAME }

/** 按工作区取布局归档键；没有工作区身份时使用单文档键。 */
export function layoutArchiveKey(storageId?: string): DocumentKey {
  return storageId === undefined ? 'documents' : ['documents', storageId]
}

/** 当前布局文档库；文档内容版本升级时换库名，旧库只作为迁移来源。 */
export const CHART_DOCUMENT_DATABASE_NAME = '@363045841yyt/klinechart-chart-documents-v2'

/** 上一版 v1 文档库；保留作为一次性迁移来源。 */
export const LEGACY_CHART_DOCUMENT_DATABASE_NAME = '@363045841yyt/klinechart-chart-documents'

/** 更早的 v8 布局库；保留作为一次性迁移来源。 */
export const LEGACY_LAYOUT_DATABASE_NAME = '@363045841yyt/klinechart-layouts'

export const chartDocumentDatabase: DatabaseDefinition = {
  name: CHART_DOCUMENT_DATABASE_NAME,
  stores: [STORE],
  steps: [{ version: 1, execute: (database) => ensureStore(database, STORE) }],
}
