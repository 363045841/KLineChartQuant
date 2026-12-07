/** 绘图模板库定义；模板列表按图元类型分键存放。 */
import { ensureStore } from '@/foundation/persistence/migration/impl/database.js'
import { migrateStore } from '@/foundation/persistence/migration/impl/storeMigration.js'
import { multiplyAlpha } from '@/foundation/tokens/index.js'
import type {
  DatabaseDefinition,
  StoreDefinition,
} from '@/foundation/persistence/migration/types.js'

const STORE: StoreDefinition = { name: 'templates' }

/** V1 templates held a style subset and the first existing label's position. */
function migrateTemplates(value: unknown, kind: IDBValidKey): unknown {
  if (!Array.isArray(value)) return value
  return value.map((template: unknown) => {
    if (!template || typeof template !== 'object' || !('style' in template) || 'settings' in template) return template
    const { style } = template
    if (!style || typeof style !== 'object' || Array.isArray(style)) return template
    const settings: Record<string, unknown> = {}
    for (const key of ['stroke', 'fill', 'strokeWidth', 'strokeStyle']) {
      const entry = (style as Record<string, unknown>)[key]
      if (entry !== undefined) settings[`style.${key}`] = key === 'fill' && typeof entry === 'string' ? multiplyAlpha(entry, 0.1) : entry
    }
    if ('labelPosition' in template && ['start', 'center', 'end'].includes(String(template.labelPosition))) {
      if (kind === 'label') settings['text.align'] = template.labelPosition === 'start' ? 'left' : template.labelPosition === 'end' ? 'right' : 'center'
      else settings['labels.position'] = template.labelPosition
    }
    return { name: 'name' in template ? template.name : undefined, settings }
  })
}

export const drawingTemplateDatabase: DatabaseDefinition = {
  name: '@363045841yyt/klinechart-drawing-templates',
  stores: [STORE],
  steps: [
    { version: 1, execute: (database) => ensureStore(database, STORE) },
    { version: 2, execute: (_database, transaction) => migrateStore(transaction, STORE.name, migrateTemplates) },
  ],
}
