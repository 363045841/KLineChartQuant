/**
 * 数据库定义到 IndexedDB 驱动的装配：版本、迁移顺序与通用建 store。
 *
 * 调用方只提供 `DatabaseDefinition`，驱动自己拼版本号和 upgrade 回调。
 */
import { createIndexedDbDriver } from '../../impl/indexedDbDriver.js'
import type { DocumentDriver } from '../../types.js'
import type { DatabaseDefinition, StoreDefinition } from '../types.js'

/** 取版本 = 最后一个条目的版本；没有步骤时为 0。 */
export function databaseVersion(database: DatabaseDefinition): number {
  return database.steps.at(-1)?.version ?? 0
}

/** 把迁移表转成驱动 upgrade；只执行 oldVersion 之后的步骤。 */
export function upgradeTo(
  database: DatabaseDefinition,
): (connection: IDBDatabase, transaction: IDBTransaction, oldVersion: number) => void {
  return (connection, transaction, oldVersion) => {
    for (const step of database.steps) {
      if (step.version > oldVersion) step.execute(connection, transaction)
    }
  }
}

/** 幂等建 store：已存在时不动，避免升级步骤重复执行时报错。 */
export function ensureStore(connection: IDBDatabase, store: StoreDefinition): void {
  if (connection.objectStoreNames.contains(store.name)) return
  connection.createObjectStore(store.name, {
    ...(store.keyPath === undefined ? {} : { keyPath: store.keyPath }),
    ...(store.autoIncrement === undefined ? {} : { autoIncrement: store.autoIncrement }),
  })
}

/**
 * 用定义创建驱动。
 *
 * @param database - 库定义
 * @returns 由调用方释放的文档驱动
 */
export function createDatabaseDriver(database: DatabaseDefinition): DocumentDriver {
  return createIndexedDbDriver({
    databaseName: database.name,
    version: databaseVersion(database),
    upgrade: upgradeTo(database),
  })
}
