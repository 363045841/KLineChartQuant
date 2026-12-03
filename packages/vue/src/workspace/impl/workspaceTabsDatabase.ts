/** 多窗口标签库沿用已发布版本，旧品种仅由图表读取和迁移。 */
import { ensureStore } from '@363045841yyt/klinechart-core/persistence'
import type {
  DatabaseDefinition,
  StoreDefinition,
} from '@363045841yyt/klinechart-core/persistence'

const STORE: StoreDefinition = { name: 'workspaces' }

export const workspaceTabsDatabase: DatabaseDefinition = {
  name: '@363045841yyt/klinechart-desktop',
  stores: [STORE],
  steps: [{ version: 2, execute: (database) => ensureStore(database, STORE) }],
}
