/**
 * 图元设置的数据流顶端：schema 声明、按路径读取、按 patch 一次性校验写入。
 *
 * UI 只发 `{ path: value }`；这里负责把所有路径收敛成完整图元快照。
 * 非法路径或非法值直接抛出领域错误，不做静默回退。
 */

import type {
  DrawingLabelPosition,
  DrawingLabels,
  DrawingLabelTarget,
  DrawingStyle,
  LineExtend,
  TimeframeVisibility,
} from '@363045841yyt/klinechart-plot-contracts'
import { GENERIC_ERROR_CODES, KLineChartError } from '@/errors.js'
import type { SettingsPatch, SettingsReading, SettingsSchema } from '@/foundation/settings/index.js'
import {
  MIXED,
  readSettingPath,
  readSettings,
  sharedSettingFields,
  writeSettingPath,
} from '@/foundation/settings/index.js'
import { requireDrawingType } from '../../shape/registry.js'
import type { DrawingKind, DrawingObject, PersistedDrawingAnchor } from '../../types.js'
import { isAnchorStorageValid } from './anchorValidation.js'
import { drawingKindSettings } from './drawingKindSpecs.js'
import { drawingLabelTargets, normalizeDrawingLabels } from './drawingLabels.js'

const LINE_STYLES: ReadonlySet<string> = new Set([
  'solid',
  'dashed',
  'dotted',
  'arrow_left',
  'arrow_right',
  'arrow_both',
])
const LABEL_POSITIONS: ReadonlySet<string> = new Set(['start', 'center', 'end'])
const TIMEFRAME_MODES: ReadonlySet<string> = new Set(['all', 'above', 'below', 'current'])
const LINE_EXTENDS: ReadonlySet<string> = new Set(['none', 'left', 'right', 'both'])

/** 取单个图元的完整设置声明。 */
export function drawingSettingsSchema(drawing: DrawingObject): SettingsSchema {
  return drawingKindSettings(drawing.kind)
}

/** 单个图元的当前设置值。 */
export function readDrawingSetting(drawing: DrawingObject, path: string): unknown {
  if (path === 'style' || path.startsWith('style.')) {
    return readSettingPath(drawing.style, path.slice('style.'.length))
  }
  if (path.startsWith('params.')) {
    return readSettingPath(drawing.params, path.slice('params.'.length))
  }
  if (path === 'labels') return drawing.labels ?? {}
  if (path === 'anchors') return drawing.anchors
  if (path === 'timeframeVisibility') return drawing.timeframeVisibility ?? { mode: 'all' }
  if (path === 'visible') return drawing.visible
  if (path === 'locked') return drawing.locked === true
  if (path === 'zIndex') return drawing.zIndex ?? 0
  if (path === 'extend') return drawing.extend ?? requireDrawingType(drawing.kind).defaultExtend
  throw invalidSetting(path, 'Unknown drawing setting path.')
}

/** 单选或多选共有的设置声明：多选只保留全部 kinds 都支持的字段。 */
export function drawingSettingsSchemaFor(drawings: readonly DrawingObject[]): SettingsSchema {
  const first = drawings[0]
  if (!first) return { fields: [] }
  if (drawings.length === 1) return drawingSettingsSchema(first)
  return { fields: sharedSettingFields(drawings.map(drawingSettingsSchema)) }
}

/** 读取一组图元的设置；不一致的字段在 values 中以 MIXED 标记。 */
export function readDrawingSettings(drawings: readonly DrawingObject[]): SettingsReading {
  return readSettings(
    drawingSettingsSchemaFor(drawings),
    (path, index) => readDrawingSetting(drawings[index]!, path),
    drawings.length,
  )
}

/** 过滤出可进入模板/工具默认值快照的设置。 */
export function persistableDrawingSettings(
  reading: SettingsReading,
): Readonly<Record<string, unknown>> {
  const patch: Record<string, unknown> = {}
  for (const field of reading.schema.fields) {
    if (field.persistable === false) continue
    const value = reading.values[field.path]
    if (value === undefined || value === MIXED) continue
    patch[field.path] = value
  }
  return patch
}

/** 应用一份 patch，返回新的完整图元；调用方再交给文档归一化。 */
export function applyDrawingSettings(drawing: DrawingObject, patch: SettingsPatch): DrawingObject {
  const next: DrawingObject = {
    ...drawing,
    style: { ...drawing.style },
    params: structuredClone(drawing.params),
    anchors: drawing.anchors.map((anchor) => ({ ...anchor })),
  }
  let paramsChanged = false
  let labelsValue: unknown = undefined
  let labelsChanged = false

  for (const [path, value] of Object.entries(patch)) {
    if (path.startsWith('style.')) {
      next.style = applyStyleSetting(next.style, path.slice('style.'.length), value)
      continue
    }
    if (path === 'params') {
      next.params = structuredClone(requireRecord(value, path))
      paramsChanged = true
      continue
    }
    if (path.startsWith('params.')) {
      writeSettingPath(next.params as Record<string, unknown>, path.slice('params.'.length), value)
      paramsChanged = true
      continue
    }
    if (path === 'labels') {
      labelsValue = value
      labelsChanged = true
      continue
    }
    if (path === 'anchors') {
      next.anchors = parseAnchors(next.kind, value)
      continue
    }
    if (path === 'timeframeVisibility') {
      next.timeframeVisibility = parseTimeframeVisibility(value)
      continue
    }
    if (path === 'visible') {
      next.visible = requireBoolean(value, path)
      continue
    }
    if (path === 'locked') {
      next.locked = requireBoolean(value, path)
      continue
    }
    if (path === 'zIndex') {
      next.zIndex = requireNumber(value, path, 0, 1_000_000)
      continue
    }
    if (path === 'extend') {
      next.extend = parseLineExtend(value)
      continue
    }
    throw invalidSetting(path, 'Unknown drawing setting path.')
  }

  if (paramsChanged) {
    const type = requireDrawingType(next.kind)
    next.params = type.params.parse(next.params)
    next.labels = normalizeDrawingLabels(next.kind, next.labels, next.params)
  }
  // 标签依赖参数生成的命名目标，必须等参数落定后再校验。
  if (labelsChanged) {
    next.labels = parseLabels(next.kind, next.params, labelsValue)
  }
  return next
}

/** 写入单个样式字段并校验；非法值直接报错。 */
function applyStyleSetting(style: DrawingStyle, key: string, value: unknown): DrawingStyle {
  switch (key) {
    case 'stroke':
    case 'fill':
    case 'textColor':
      return { ...style, [key]: requireColor(value, key) }
    case 'strokeWidth':
      return { ...style, strokeWidth: requireNumber(value, key, 0.1, 100) }
    case 'strokeStyle':
      return { ...style, strokeStyle: requireLineStyle(value) }
    case 'fillOpacity':
      return { ...style, fillOpacity: requireNumber(value, key, 0, 1) }
    case 'pointRadius':
      return { ...style, pointRadius: requireNumber(value, key, 0, 1000) }
    case 'fontSize':
      return { ...style, fontSize: requireNumber(value, key, 1, 200) }
    default:
      throw invalidSetting(`style.${key}`, 'Unknown drawing style field.')
  }
}

/** 标签映射必须落在当前 kind 的命名目标内，文字与位置都做严格校验。 */
function parseLabels(
  kind: DrawingKind,
  params: Readonly<Record<string, unknown>>,
  value: unknown,
): DrawingLabels {
  const record = requireRecord(value, 'labels')
  const allowed = new Set(drawingLabelTargets(kind, params as Record<string, unknown>))
  const labels: DrawingLabels = {}
  for (const [target, raw] of Object.entries(record)) {
    if (!allowed.has(target as DrawingLabelTarget)) {
      throw invalidSetting('labels', `Unknown label target '${target}'.`)
    }
    const entry = requireRecord(raw, `labels.${target}`)
    if (typeof entry.text !== 'string') {
      throw invalidSetting(`labels.${target}.text`, 'Label text must be a string.')
    }
    if (typeof entry.position !== 'string' || !LABEL_POSITIONS.has(entry.position)) {
      throw invalidSetting(`labels.${target}.position`, 'Label position is invalid.')
    }
    if (entry.text.length > 0) {
      labels[target as DrawingLabelTarget] = {
        text: entry.text,
        position: entry.position as DrawingLabelPosition,
      }
    }
  }
  return labels
}

/** 锚点数组必须与当前 kind 的持久槽位完全对应。 */
function parseAnchors(kind: DrawingKind, value: unknown): PersistedDrawingAnchor[] {
  if (!Array.isArray(value)) throw invalidSetting('anchors', 'Anchors must be an array.')
  const slots = requireDrawingType(kind).anchorSpec().slots
  if (value.length !== slots.length) {
    throw invalidSetting('anchors', 'Anchor count does not match the drawing kind.')
  }
  return value.map((raw, index) => {
    const anchor = requireRecord(raw, `anchors.${index}`)
    if (typeof anchor.id !== 'string') {
      throw invalidSetting(`anchors.${index}.id`, 'Anchor id must be a string.')
    }
    const storage = slots[index]!.storage
    if (!isAnchorStorageValid(anchor as PersistedDrawingAnchor, storage)) {
      throw invalidSetting(`anchors.${index}`, 'Anchor coordinates do not match the slot.')
    }
    return { ...(anchor as PersistedDrawingAnchor) }
  })
}

/** 周期可见性只接受契约里的四种模式。 */
function parseTimeframeVisibility(value: unknown): TimeframeVisibility {
  const record = requireRecord(value, 'timeframeVisibility')
  const mode = record.mode
  if (typeof mode !== 'string' || !TIMEFRAME_MODES.has(mode)) {
    throw invalidSetting('timeframeVisibility', 'Unknown timeframe visibility mode.')
  }
  if (mode === 'all') return { mode: 'all' }
  if (typeof record.period !== 'string' || record.period.length === 0) {
    throw invalidSetting('timeframeVisibility', 'Timeframe visibility needs a period.')
  }
  return { mode: mode as 'above' | 'below' | 'current', period: record.period }
}

/** 延伸语义只接受四个契约值。 */
function parseLineExtend(value: unknown): LineExtend {
  if (typeof value !== 'string' || !LINE_EXTENDS.has(value)) {
    throw invalidSetting('extend', 'Unknown line extend mode.')
  }
  return value as LineExtend
}

/** 线型只接受 DrawingStyle 声明的值。 */
function requireLineStyle(value: unknown): NonNullable<DrawingStyle['strokeStyle']> {
  if (typeof value !== 'string' || !LINE_STYLES.has(value)) {
    throw invalidSetting('style.strokeStyle', 'Unknown line style.')
  }
  return value as NonNullable<DrawingStyle['strokeStyle']>
}

/** 颜色必须是非空字符串。 */
function requireColor(value: unknown, path: string): string {
  if (typeof value !== 'string' || value.length === 0) {
    throw invalidSetting(path, 'Color must be a non-empty string.')
  }
  return value
}

/** 数值必须有限且落在区间内。 */
function requireNumber(value: unknown, path: string, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) {
    throw invalidSetting(path, `Number must be finite and between ${min} and ${max}.`)
  }
  return value
}

/** 布尔值必须显式给出。 */
function requireBoolean(value: unknown, path: string): boolean {
  if (typeof value !== 'boolean') throw invalidSetting(path, 'Value must be a boolean.')
  return value
}

/** 普通对象校验；数组与 null 都不接受。 */
function requireRecord(value: unknown, path: string): Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw invalidSetting(path, 'Value must be an object.')
  }
  return value as Record<string, unknown>
}

/** 统一的非法设置错误；携带路径便于 UI 定位。 */
function invalidSetting(path: string, message: string): KLineChartError {
  return new KLineChartError(GENERIC_ERROR_CODES.INVALID_PARAM, message, {
    details: { path },
  })
}
