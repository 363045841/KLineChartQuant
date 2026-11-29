/**
 * 浏览器警报库定义：规则与触发记录各一个 object store。
 *
 * 旧版本把两类数据放在单个 `alerts` store；该格式未发布，升级时直接删除重建。
 */
import { ensureStore } from '@/foundation/persistence/migration/impl/database.js'
import type {
  DatabaseDefinition,
  StoreDefinition,
} from '@/foundation/persistence/migration/types.js'

/** 规则：主键就是规则 id。 */
export const ALERT_RULES_STORE: StoreDefinition = { name: 'rules', keyPath: 'id' }

/** 触发记录：主键由 IndexedDB 自增生成。 */
export const ALERT_TRIGGERS_STORE: StoreDefinition = { name: 'triggers', autoIncrement: true }

const LEGACY_STORE = 'alerts'

export const alertDatabase: DatabaseDefinition = {
  name: '@363045841yyt/klinechart-alerts',
  stores: [ALERT_RULES_STORE, ALERT_TRIGGERS_STORE],
  steps: [
    {
      version: 2,
      execute: (database) => {
        if (database.objectStoreNames.contains(LEGACY_STORE)) database.deleteObjectStore(LEGACY_STORE)
        ensureStore(database, ALERT_RULES_STORE)
        ensureStore(database, ALERT_TRIGGERS_STORE)
      },
    },
  ],
}
