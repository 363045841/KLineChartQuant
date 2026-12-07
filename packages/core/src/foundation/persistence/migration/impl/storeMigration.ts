/**
 * 升级事务内的逐条数据迁移：数据库结构变更与内容迁移共用同一入口。
 *
 * 只在 versionchange 事务内调用；没有变化的记录不重写。
 */

/**
 * 迁移一个 object store 的全部记录。
 *
 * @param transaction 升级事务
 * @param storeName 目标 store
 * @param migrate 记录变换；返回原对象表示不变
 */
export function migrateStore(
  transaction: IDBTransaction,
  storeName: string,
  migrate: (value: unknown, key: IDBValidKey) => unknown,
): void {
  const request = transaction.objectStore(storeName).openCursor()
  request.onsuccess = () => {
    const cursor = request.result
    if (cursor === null) return
    const value: unknown = cursor.value
    const next = migrate(value, cursor.primaryKey)
    if (next !== value) cursor.update(next)
    cursor.continue()
  }
}
