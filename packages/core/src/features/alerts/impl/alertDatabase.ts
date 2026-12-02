/**
 * 浏览器警报库定义：规则与触发记录各一个 object store。
 *
 * 旧版本把两类数据放在单个 `alerts` store；该格式未发布，升级时直接删除重建。
 * 版本 3 把旧周期写法一次性迁移成 TV/Pine 写法，之后运行时只认新值。
 */
import { migrateLegacyInstrument, migrateLegacyPeriod } from '@/data/provider/legacyPeriods.js'
import { isInstrumentDescriptor } from '@/data/symbolSpecGuard.js'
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

/** 只接受普通记录形状；损坏的数据原样保留，交给读取端报错。 */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** 迁移规则记录里的周期和品种能力声明。 */
function migrateRule(value: unknown): unknown {
  if (!isRecord(value)) return value
  const period =
    typeof value.period === 'string' ? migrateLegacyPeriod(value.period) : value.period
  const instrument = isInstrumentDescriptor(value.instrument)
    ? migrateLegacyInstrument(value.instrument)
    : value.instrument
  return period === value.period && instrument === value.instrument
    ? value
    : { ...value, period, instrument }
}

/** 迁移触发记录里的周期快照。 */
function migrateTrigger(value: unknown): unknown {
  if (!isRecord(value) || typeof value.period !== 'string') return value
  const period = migrateLegacyPeriod(value.period)
  return period === value.period ? value : { ...value, period }
}

/** 在升级事务内逐条改写一个 store；没有变化的记录不重写。 */
function migrateStore(
  transaction: IDBTransaction,
  name: string,
  migrate: (value: unknown) => unknown,
): void {
  const request = transaction.objectStore(name).openCursor()
  request.onsuccess = () => {
    const cursor = request.result
    if (cursor === null) return
    const value: unknown = cursor.value
    const next = migrate(value)
    if (next !== value) cursor.update(next)
    cursor.continue()
  }
}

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
    {
      version: 3,
      execute: (_database, transaction) => {
        migrateStore(transaction, ALERT_RULES_STORE.name, migrateRule)
        migrateStore(transaction, ALERT_TRIGGERS_STORE.name, migrateTrigger)
      },
    },
  ],
}
