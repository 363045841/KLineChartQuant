/**
 * 布局库定义：数据库结构版本独立于 LayoutDocument 版本。
 *
 * 已发布库版本从 5 起只升不降；第 5 步升级第 6 版文档到第 7 版，
 * 第 6 步升级第 7 版文档到第 8 版。更早版本交给读取边界。
 */
import { isDrawingsDocument } from '@/engine/drawing/index.js'
import { ensureStore } from '@/foundation/persistence/migration/impl/database.js'
import { migrateStore } from '@/foundation/persistence/migration/impl/storeMigration.js'
import type {
  DatabaseDefinition,
  StoreDefinition,
} from '@/foundation/persistence/migration/types.js'
import { documentVersion, migrateLayoutDocument } from './migrateLayoutDocument.js'

const STORE: StoreDefinition = { name: 'layouts' }

/** 只接受普通记录形状。 */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** 按给定版本号迁移归档里的文档；只处理差一个版本的记录。 */
function migrateArchiveAtVersion(value: unknown, nextVersion: number): unknown {
  if (!isRecord(value) || !isRecord(value.documents)) return value
  let changed = false
  const documents: Record<string, unknown> = {}
  for (const [id, document] of Object.entries(value.documents)) {
    if (
      isRecord(document) &&
      documentVersion(document) >= 6 && documentVersion(document) < nextVersion &&
      isDrawingsDocument(document)
    ) {
      documents[id] = migrateLayoutDocument(document, nextVersion)
      changed = true
    } else {
      documents[id] = document
    }
  }
  return changed ? { ...value, documents } : value
}

/** 第 5 步：第 6 版布局 → 第 7 版。 */
export function migrateLayoutArchiveRecordV7(value: unknown): unknown {
  return migrateArchiveAtVersion(value, 7)
}

/** 第 6 步：第 7 版布局 → 第 8 版。 */
export function migrateLayoutArchiveRecord(value: unknown): unknown {
  return migrateArchiveAtVersion(value, 8)
}

export const layoutDatabase: DatabaseDefinition = {
  name: '@363045841yyt/klinechart-layouts',
  stores: [STORE],
  steps: [
    { version: 4, execute: (database) => ensureStore(database, STORE) },
    {
      version: 6,
      execute: (_database, transaction) => {
        migrateStore(transaction, STORE.name, migrateLayoutArchiveRecord)
      },
    },
  ],
}
