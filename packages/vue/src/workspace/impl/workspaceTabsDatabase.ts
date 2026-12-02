/** 桌面多窗口标签库定义；版本 2 一次性迁移旧周期写法。 */
import { isSymbolSpec, migrateLegacySymbolSpec } from '@363045841yyt/klinechart-core/market-data'
import { ensureStore } from '@363045841yyt/klinechart-core/persistence'
import type {
  DatabaseDefinition,
  StoreDefinition,
} from '@363045841yyt/klinechart-core/persistence'

const STORE: StoreDefinition = { name: 'workspaces' }

/** 迁移一个工作区记录里的标签品种周期；没有变化时返回入参本身。 */
function migrateWorkspaceRecord(value: unknown): unknown {
  if (typeof value !== 'object' || value === null) return value
  const record = value as Record<string, unknown>
  if (!Array.isArray(record.tabs)) return value
  let changed = false
  const tabs = record.tabs.map((item) => {
    if (typeof item !== 'object' || item === null) return item
    const tab = item as Record<string, unknown>
    if (!isSymbolSpec(tab.spec)) return item
    const spec = migrateLegacySymbolSpec(tab.spec)
    if (spec === tab.spec) return item
    changed = true
    return { ...tab, spec }
  })
  return changed ? { ...record, tabs } : value
}

export const workspaceTabsDatabase: DatabaseDefinition = {
  name: '@363045841yyt/klinechart-desktop',
  stores: [STORE],
  steps: [
    { version: 1, execute: (database) => ensureStore(database, STORE) },
    {
      version: 2,
      execute: (_database, transaction) => {
        const request = transaction.objectStore(STORE.name).openCursor()
        request.onsuccess = () => {
          const cursor = request.result
          if (cursor === null) return
          const value: unknown = cursor.value
          const next = migrateWorkspaceRecord(value)
          if (next !== value) cursor.update(next)
          cursor.continue()
        }
      },
    },
  ],
}
