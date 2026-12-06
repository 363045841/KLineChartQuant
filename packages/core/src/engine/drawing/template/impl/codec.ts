/**
 * 模板持久化编解码：读取时丢弃脏数据，写入时只保留模板字段。
 */

import type { PersistenceCodec } from '@/foundation/persistence/index.js'
import type { DrawingTemplate } from '../types.js'

/** 校验一条记录是否是可用的模板。 */
function isDrawingTemplate(value: unknown): value is DrawingTemplate {
  if (!value || typeof value !== 'object') return false
  const record = value as Record<string, unknown>
  if (typeof record.name !== 'string' || !record.name.trim()) return false
  return (
    record.settings !== null &&
    typeof record.settings === 'object' &&
    !Array.isArray(record.settings)
  )
}

/** 写盘前拷贝成纯对象：IndexedDB 与内存仓库都无法克隆 Vue proxy。 */
export function toPlainTemplate(template: DrawingTemplate): DrawingTemplate {
  return { name: template.name, settings: { ...template.settings } }
}

export const templateCodec: PersistenceCodec<DrawingTemplate[]> = {
  decode(value) {
    if (!Array.isArray(value)) return null
    return value.filter(isDrawingTemplate)
  },
  encode(value) {
    return value.map(toPlainTemplate)
  },
}
