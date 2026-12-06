/**
 * 模板与图元之间的映射：抓取 schema 中可持久化的设置，应用时再按当前 schema 过滤。
 */

import type { SettingsPatch, SettingsSchema } from '@/foundation/settings/index.js'
import {
  persistableDrawingSettings,
  readDrawingSettings,
} from '../../model/impl/drawingSettings.js'
import type { DrawingObject } from '../../types.js'
import type { DrawingTemplate } from '../types.js'

/**
 * 模板中与目标 schema 兼容的字段。
 *
 * 旧模板可能来自更早的图元形状；只取当前声明里仍可持久化的路径。
 */
export function templateSettingsFor(
  template: DrawingTemplate,
  schema: SettingsSchema,
): SettingsPatch {
  const allowed = new Set(
    schema.fields.filter((field) => field.persistable !== false).map((field) => field.path),
  )
  const patch: Record<string, unknown> = {}
  for (const [path, value] of Object.entries(template.settings)) {
    if (allowed.has(path)) patch[path] = value
  }
  return patch
}

/** 把图元当前设置抓取成一份命名模板；没有可保存字段时返回 null。 */
export function captureDrawingTemplate(
  name: string,
  drawing: DrawingObject,
): DrawingTemplate | null {
  const settings = persistableDrawingSettings(readDrawingSettings([drawing]))
  return Object.keys(settings).length > 0 ? { name, settings } : null
}
