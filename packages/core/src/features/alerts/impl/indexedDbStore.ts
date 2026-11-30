/**
 * IndexedDB 警报存储：规则按 id 一行，触发记录按自增主键一行。
 *
 * 追加与裁剪在同一个事务内完成；读取按主键倒序，天然是从新到旧。
 */
import { createDatabaseDriver } from '@/foundation/persistence/migration/impl/database.js'
import type { DocumentDriver, DocumentEntry } from '@/foundation/persistence/types.js'
import type {
  AlertRule,
  AlertRuleId,
  AlertRuleRepository,
  AlertStore,
  AlertTrigger,
  AlertTriggerDraft,
  AlertTriggerRepository,
  AlertTriggerWindow,
} from '../types.js'
import { ALERT_RULES_STORE, ALERT_TRIGGERS_STORE, alertDatabase } from './alertDatabase.js'

export interface BrowserAlertStoreOptions {
  /** 触发记录的全局滚动窗口。 */
  readonly maxLogs: number
}

/** 把存储条目还原成触发记录；主键即 id。 */
function toTrigger(entry: DocumentEntry): AlertTrigger {
  return Object.freeze({ id: Number(entry.key), ...(entry.value as AlertTriggerDraft) })
}

/** 条目按主键升序返回，倒序即从新到旧。 */
function newestFirst(entries: readonly DocumentEntry[]): readonly AlertTrigger[] {
  return entries.map(toTrigger).sort((left, right) => right.id - left.id)
}

/**
 * 打开浏览器警报存储。
 *
 * @param options - 触发记录窗口大小
 * @returns 规则与触发仓库共用一条连接
 */
export function openBrowserAlertStore(options: BrowserAlertStoreOptions): AlertStore {
  const driver: DocumentDriver = createDatabaseDriver(alertDatabase)

  const rules: AlertRuleRepository = {
    list: () =>
      driver.transaction([ALERT_RULES_STORE.name], 'readonly', async (transaction) => {
        const entries = await transaction.entries(ALERT_RULES_STORE.name)
        return entries
          .map((entry) => entry.value as AlertRule)
          .sort((left, right) => left.createdAt - right.createdAt)
      }),
    put: (rule) =>
      driver.transaction([ALERT_RULES_STORE.name], 'readwrite', async (transaction) => {
        await transaction.put(ALERT_RULES_STORE.name, rule)
      }),
    remove: (id: AlertRuleId) =>
      driver.transaction([ALERT_RULES_STORE.name], 'readwrite', async (transaction) => {
        await transaction.delete(ALERT_RULES_STORE.name, id)
      }),
  }

  const triggers: AlertTriggerRepository = {
    list: () =>
      driver.transaction([ALERT_TRIGGERS_STORE.name], 'readonly', async (transaction) =>
        newestFirst(await transaction.entries(ALERT_TRIGGERS_STORE.name)),
      ),
    append: (draft, completed) =>
      driver.transaction(
        completed ? [ALERT_TRIGGERS_STORE.name, ALERT_RULES_STORE.name] : [ALERT_TRIGGERS_STORE.name],
        'readwrite',
        async (transaction): Promise<AlertTriggerWindow> => {
          await transaction.put(ALERT_TRIGGERS_STORE.name, draft)
          const window = newestFirst(await transaction.entries(ALERT_TRIGGERS_STORE.name))
          for (const extra of window.slice(options.maxLogs)) {
            await transaction.delete(ALERT_TRIGGERS_STORE.name, extra.id)
          }
          const kept = window.slice(0, options.maxLogs)
          const trigger = kept[0]
          if (trigger === undefined) throw new Error('Alert trigger append produced no record')
          if (completed) await transaction.put(ALERT_RULES_STORE.name, completed)
          return { trigger, triggers: kept }
        },
      ),
    clear: (ruleId?: AlertRuleId) =>
      driver.transaction(
        [ALERT_TRIGGERS_STORE.name],
        'readwrite',
        async (transaction) => {
          const window = newestFirst(await transaction.entries(ALERT_TRIGGERS_STORE.name))
          const removed =
            ruleId === undefined ? window : window.filter((item) => item.ruleId === ruleId)
          for (const item of removed) {
            await transaction.delete(ALERT_TRIGGERS_STORE.name, item.id)
          }
          return ruleId === undefined
            ? []
            : window.filter((item) => item.ruleId !== ruleId)
        },
      ),
  }

  return {
    rules,
    triggers,
    dispose: () => driver.dispose(),
  }
}
