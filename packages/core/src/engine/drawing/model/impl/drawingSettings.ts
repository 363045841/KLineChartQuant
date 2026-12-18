/**
 * 图元设置的数据流顶端：schema 声明、按路径读取、按 patch 一次性校验写入。
 *
 * UI 只发 `{ path: value }`；这里负责把所有路径收敛成完整图元快照。
 * 非法路径或非法值直接抛出领域错误，不做静默回退。
 */

import {
  LABEL_POSITION_VALUES,
  LINE_EXTEND_VALUES,
  TIMEFRAME_MODE_VALUES,
} from '@363045841yyt/klinechart-plot-contracts'
import type {
  DrawingLabelPosition,
  DrawingLabels,
  DrawingLabelTarget,
  DrawingStyle,
  DrawingText,
  LineExtend,
  TimeframeVisibility,
} from '@363045841yyt/klinechart-plot-contracts'
import { GENERIC_ERROR_CODES, KLineChartError } from '@/errors.js'
import type {
  SettingOption,
  SettingsPatch,
  SettingsReading,
  SettingsSchema,
} from '@/foundation/settings/index.js'
import {
  MIXED,
  readSettingPath,
  readSettings,
  sharedSettingFields,
  writeSettingPath,
} from '@/foundation/settings/index.js'
import { requireDrawingType } from '../../shape/registry.js'
import { constrainDrawingAnchors } from '../../shape/sharedAnchors.js'
import type { DrawingKind, DrawingObject, PersistedDrawingAnchor } from '../../types.js'
import { isAnchorStorageValid } from './anchorValidation.js'
import { DRAWING_TIMEFRAME_AUTO, finerTimeframes } from '../../data/impl/finerTimeframes.js'
import { drawingKindSettings } from './drawingKindSpecs.js'
import { drawingLabelTargets, readDrawingLabel } from './drawingLabels.js'
import { normalizeCurrentDrawing } from './drawingNormalization.js'

const LABEL_POSITIONS: ReadonlySet<string> = new Set(LABEL_POSITION_VALUES)
const TIMEFRAME_MODES: ReadonlySet<string> = new Set(TIMEFRAME_MODE_VALUES)
const LINE_EXTENDS: ReadonlySet<string> = new Set(LINE_EXTEND_VALUES)

/** 取单个图元的完整设置声明。 */
function drawingSettingsSchema(drawing: DrawingObject): SettingsSchema {
  return drawingKindSettings(drawing.kind)
}

/** 单个图元的当前设置值。 */
function readDrawingSetting(drawing: DrawingObject, path: string): unknown {
  if (path.startsWith('style.')) {
    return readSettingPath(drawing.style, path.slice('style.'.length))
  }
  if (path.startsWith('params.')) {
    return readSettingPath(drawing.params, path.slice('params.'.length))
  }
  if (path === 'labels') return drawing.labels ?? {}
  if (path === 'labels.position') return firstExistingLabelTarget(drawing)?.[1].position
  if (path === 'text') return drawing.text ?? { value: '', align: 'left', verticalAlign: 'top' }
  if (path === 'text.align') return drawing.text?.align
  if (path === 'anchors') return drawing.anchors
  if (path === 'timeframeVisibility') return drawing.timeframeVisibility ?? { mode: 'all' }
  if (path === 'visible') return drawing.visible
  if (path === 'locked') return drawing.locked === true
  if (path === 'extend') return drawing.extend ?? requireDrawingType(drawing.kind).defaultExtend
  throw invalidSetting(path, `Unknown drawing setting path '${path}'.`)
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

/**
 * 把数据源能力投影进 `params.timeframe`：只保留自动档位与可用更细档位。
 *
 * 没有可用档位时移除该字段，设置面板与 chip 都不再提供数据源不支持的周期。
 *
 * @param reading 图元设置读取结果
 * @param supported 数据源声明支持的周期
 * @param chartPeriod 图表周期
 * @returns 收窄后的读取结果；其他字段保持原样
 */
export function projectFinerTimeframeSetting(
  reading: SettingsReading,
  supported: readonly string[],
  chartPeriod: string | undefined,
): SettingsReading {
  const field = reading.schema.fields.find((item) => item.path === 'params.timeframe')
  if (field === undefined || field.kind !== 'select' || chartPeriod === undefined) return reading
  const finer = finerTimeframes(supported, chartPeriod)
  if (finer.length === 0) {
    return {
      ...reading,
      schema: {
        ...reading.schema,
        fields: reading.schema.fields.filter((item) => item !== field),
      },
    }
  }
  const options: readonly SettingOption[] = [
    DRAWING_TIMEFRAME_AUTO,
    ...finer.map((item) => ({ value: item.value, label: item.label })),
  ]
  return {
    ...reading,
    schema: {
      ...reading.schema,
      fields: reading.schema.fields.map((item) =>
        item === field ? { ...item, options } : item,
      ),
    },
  }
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
  let next: DrawingObject = { ...drawing }
  let paramsChanged = false
  let labelsValue: unknown = undefined
  let labelsChanged = false

  for (const [path, value] of Object.entries(patch)) {
    if (path.startsWith('style.')) {
      next.style = applyStyleSetting(next.kind, next.style, path.slice('style.'.length), value)
      continue
    }
    if (path === 'params') {
      next.params = structuredClone(requireRecord(value, path))
      paramsChanged = true
      continue
    }
    if (path.startsWith('params.')) {
      if (!paramsChanged) next.params = structuredClone(drawing.params)
      writeSettingPath(next.params as Record<string, unknown>, path.slice('params.'.length), value)
      paramsChanged = true
      continue
    }
    if (path === 'labels') {
      labelsValue = value
      labelsChanged = true
      continue
    }
    if (path === 'labels.position') continue
    if (path === 'text') {
      next.text = parseDrawingText(next.text, value)
      continue
    }
    if (path === 'text.align') {
      if (value !== 'left' && value !== 'center' && value !== 'right') throw invalidSetting(path, 'Invalid text alignment.')
      const text = next.text ?? requireDrawingType(next.kind).defaultText?.()
      if (text) next.text = { ...text, align: value }
      continue
    }
    if (path === 'anchors') {
      const anchors = parseAnchors(next.kind, value)
      const changed = anchors.flatMap((anchor, index) => JSON.stringify(anchor) === JSON.stringify(drawing.anchors[index]) ? [] : [index])
      next.anchors = constrainDrawingAnchors(requireDrawingType(next.kind), anchors, changed.length === 1 ? changed[0] : undefined)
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
    if (path === 'extend') {
      next.extend = parseLineExtend(value)
      continue
    }
    throw invalidSetting(path, 'Unknown drawing setting path.')
  }

  next = normalizeCurrentDrawing(next)
  // 标签依赖参数生成的命名目标，必须等参数落定后再校验。
  if (labelsChanged) {
    next.labels = parseLabels(next.kind, next.params, labelsValue)
  }
  if (Object.hasOwn(patch, 'labels.position')) {
    const position = patch['labels.position']
    if (typeof position !== 'string' || !LABEL_POSITIONS.has(position)) throw invalidSetting('labels.position', 'Label position is invalid.')
    const existing = firstExistingLabelTarget(next)
    if (existing) next.labels = { ...next.labels, [existing[0]]: { ...existing[1], position: position as DrawingLabelPosition } }
  }
  return next
}

/** 模板仅复用已有标签的位置，文本仍由目标图元持有。 */
function firstExistingLabelTarget(drawing: DrawingObject) {
  for (const target of drawingLabelTargets(drawing.kind, drawing.params)) {
    const label = drawing.labels?.[target]
    if (label) return [target, label] as const
  }
  return undefined
}

/** 按形状的样式声明写入单个字段；约束与设置面板来自同一份声明。 */
function applyStyleSetting(
  kind: DrawingKind,
  style: DrawingStyle,
  key: string,
  value: unknown,
): DrawingStyle {
  const path = `style.${key}`
  const field = requireDrawingType(kind)
    .styleSpec()
    .fields.find((candidate) => candidate.path === key)
  if (!field) throw invalidSetting(path, 'Unknown drawing style field.')
  switch (field.kind) {
    case 'color':
      return { ...style, [field.path]: requireColor(value, path) }
    case 'number':
      return { ...style, [field.path]: requireNumber(value, path, field.min, field.max) }
    case 'lineStyle': {
      const option = field.options.find((candidate) => candidate.value === value)
      if (!option) throw invalidSetting(path, 'Unknown line style.')
      return { ...style, strokeStyle: option.value }
    }
    case 'select': {
      const option = field.options.find((candidate) => candidate.value === value)
      if (!option) throw invalidSetting(path, `Unknown ${field.path} value.`)
      return { ...style, arrow: option.value }
    }
    case 'boolean':
      return { ...style, [field.path]: requireBoolean(value, path) }
  }
}

/** 文字内容统一由 DrawingText 承载；用户只改 value，排版字段沿用当前值。 */
function parseDrawingText(
  current: DrawingText | undefined,
  value: unknown,
): DrawingText {
  const record = requireRecord(value, 'text')
  if (typeof record.value !== 'string') throw invalidSetting('text.value', 'Text value must be a string.')
  return {
    value: record.value,
    align: current?.align ?? 'left',
    verticalAlign: current?.verticalAlign ?? 'top',
    ...(current?.offsetY === undefined ? {} : { offsetY: current.offsetY }),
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
    const entry = readDrawingLabel(raw)
    if (!entry) throw invalidSetting(`labels.${target}`, 'Invalid label.')
    if (entry.text.length > 0) labels[target as DrawingLabelTarget] = entry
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
