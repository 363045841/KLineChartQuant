/**
 * 指标模板库定义；模板文档版本由 `INDICATOR_TEMPLATE_VERSION` 管理。
 *
 * 版本 2 为旧归档补上 schemaVersion，模板文档内容仍沿用版本 1。
 */
import { ensureStore } from '@/foundation/persistence/migration/impl/database.js'
import type {
  DatabaseDefinition,
  StoreDefinition,
} from '@/foundation/persistence/migration/types.js'
import { migrateTemplateArchiveToV2 } from './templateArchiveCodec.js'

export const INDICATOR_TEMPLATE_STORE: StoreDefinition = { name: 'templates' }
export const INDICATOR_TEMPLATE_ARCHIVE_KEY = 'archive'

export const indicatorTemplateDatabase: DatabaseDefinition = {
  name: '@363045841yyt/klinechart-indicator-templates',
  stores: [INDICATOR_TEMPLATE_STORE],
  steps: [
    { version: 1, execute: (database) => ensureStore(database, INDICATOR_TEMPLATE_STORE) },
    {
      version: 2,
      execute: (_database, transaction) => {
        const store = transaction.objectStore(INDICATOR_TEMPLATE_STORE.name)
        const request = store.get(INDICATOR_TEMPLATE_ARCHIVE_KEY)
        request.onsuccess = () => {
          const value: unknown = request.result
          const next = migrateTemplateArchiveToV2(value)
          if (next !== value) store.put(next, INDICATOR_TEMPLATE_ARCHIVE_KEY)
        }
      },
    },
  ],
}
