/**
 * 图元外部输入的统一字段校验：创建、声明式更新 patch 与设置面板共用同一声明。
 *
 * 所有非法输入在此边界显式失败：未知参数键、未知文字对齐、非法周期可见性都不做静默丢弃。
 */

import type { DrawingText, TimeframeVisibility } from '@363045841yyt/klinechart-plot-contracts'
import {
  TEXT_ALIGN_VALUES,
  TEXT_VERTICAL_ALIGN_VALUES,
  TIMEFRAME_MODE_VALUES,
} from '@363045841yyt/klinechart-plot-contracts'
import { invalidDrawingParams, invalidDrawingParamValue } from '../../shape/base.js'
import { requireDrawingType } from '../../shape/registry.js'
import type { DrawingKind, DrawingObject, PersistedDrawingAnchor } from '../../types.js'
import type { UpdateDrawingPatch } from '../types.js'
import { applyDrawingLabelsPatch } from './drawingLabels.js'

/** 从值表里按字面量查找，找不到时返回 undefined；调用方负责报错。 */
function parseLiteralValue<const T extends string>(
  values: readonly T[],
  raw: unknown,
): T | undefined {
  return values.find((value) => value === raw)
}

/** 普通对象判定；数组与 null 都不是参数对象。 */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** 布尔字段校验。 */
function requireBoolean(kind: DrawingKind, value: unknown, field: string): boolean {
  if (typeof value !== 'boolean') {
    invalidDrawingParamValue(kind, field, 'a boolean (true or false)')
  }
  return value
}

/** 有限数值字段校验。 */
function requireFiniteNumber(kind: DrawingKind, value: unknown, field: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    invalidDrawingParamValue(kind, field, 'a finite number')
  }
  return value
}

/** 从参数 codec 的可编辑字段派生顶层参数键，避免再维护一份参数名清单。 */
function parameterKeys(kind: DrawingKind): ReadonlySet<string> {
  const type = requireDrawingType(kind)
  return new Set(
    type.params
      .fields()
      .flatMap((field) =>
        field.path.startsWith('params.') ? [field.path.slice('params.'.length).split('.')[0]!] : [],
      ),
  )
}

/**
 * 解析图元参数：先拒绝未知键，再交给种类 codec 做类型与范围校验。
 *
 * @param kind 图元种类
 * @param raw 外部输入参数
 * @returns codec 解析后的完整参数
 */
export function parseDrawingParams(
  kind: DrawingKind,
  raw: Readonly<Record<string, unknown>>,
): Record<string, unknown> {
  if (!isRecord(raw)) {
    throw invalidDrawingParamValue(kind, 'params', 'an object')
  }
  const allowed = parameterKeys(kind)
  const unknown = Object.keys(raw).find((key) => !allowed.has(key))
  if (unknown !== undefined) {
    const allowedText = [...allowed].join(', ')
    throw invalidDrawingParams(
      kind,
      allowedText.length === 0
        ? `Drawing kind '${kind}' has no parameters; unexpected '${unknown}'.`
        : `Unknown parameter '${unknown}' for '${kind}'. Allowed parameters: ${allowedText}.`,
      unknown,
    )
  }
  const codec = requireDrawingType(kind).params
  return (codec.parseInput ?? codec.parse)(raw)
}

/**
 * 解析文字内容与排版：省略的排版字段沿用当前值，其次取种类默认值。
 *
 * @param kind 图元种类
 * @param current 当前文字（更新时）
 * @param raw 外部文字输入
 * @returns 完整的 DrawingText
 */
export function parseDrawingText(
  kind: DrawingKind,
  current: DrawingText | undefined,
  raw: unknown,
): DrawingText {
  const type = requireDrawingType(kind)
  if (type.textIsContent !== true) {
    throw invalidDrawingParams(kind, `Drawing kind '${kind}' does not take text content.`, 'text')
  }
  if (!isRecord(raw)) {
    throw invalidDrawingParamValue(kind, 'text', 'an object with value and optional layout fields')
  }
  const record = raw
  if (typeof record.value !== 'string') {
    throw invalidDrawingParamValue(kind, 'text.value', 'a string')
  }
  const align =
    record.align === undefined ? undefined : parseLiteralValue(TEXT_ALIGN_VALUES, record.align)
  if (record.align !== undefined && align === undefined) {
    throw invalidDrawingParamValue(kind, 'text.align', `one of ${TEXT_ALIGN_VALUES.join(', ')}`)
  }
  const verticalAlign =
    record.verticalAlign === undefined
      ? undefined
      : parseLiteralValue(TEXT_VERTICAL_ALIGN_VALUES, record.verticalAlign)
  if (record.verticalAlign !== undefined && verticalAlign === undefined) {
    throw invalidDrawingParamValue(
      kind,
      'text.verticalAlign',
      `one of ${TEXT_VERTICAL_ALIGN_VALUES.join(', ')}`,
    )
  }
  const fallback = current ?? type.defaultText?.()
  const resolvedAlign = align ?? fallback?.align ?? 'left'
  const resolvedVerticalAlign = verticalAlign ?? fallback?.verticalAlign ?? 'top'
  let offsetY = fallback?.offsetY
  if (record.offsetY !== undefined) {
    const candidate = record.offsetY
    if (typeof candidate !== 'number' || !Number.isFinite(candidate)) {
      throw invalidDrawingParamValue(kind, 'text.offsetY', 'a finite number')
    }
    offsetY = candidate
  }
  return {
    value: record.value,
    align: resolvedAlign,
    verticalAlign: resolvedVerticalAlign,
    ...(offsetY === undefined ? {} : { offsetY }),
  }
}

/**
 * 解析周期可见性：只有 all 可以省略参考周期。
 *
 * @param kind 图元种类
 * @param value 外部输入
 * @returns 规范化后的周期可见性
 */
export function parseTimeframeVisibility(kind: DrawingKind, value: unknown): TimeframeVisibility {
  if (!isRecord(value)) {
    invalidDrawingParamValue(kind, 'timeframeVisibility', 'an object')
  }
  const mode = parseLiteralValue(TIMEFRAME_MODE_VALUES, value.mode)
  if (mode === undefined) {
    invalidDrawingParamValue(
      kind,
      'timeframeVisibility.mode',
      `one of ${TIMEFRAME_MODE_VALUES.join(', ')}`,
    )
  }
  if (mode === 'all') return { mode: 'all' }
  if (typeof value.period !== 'string' || value.period.length === 0) {
    invalidDrawingParamValue(
      kind,
      'timeframeVisibility.period',
      `present when mode is '${mode}' (for example "D")`,
    )
  }
  return { mode, period: value.period }
}

/**
 * 把一个声明式 patch 合并成完整图元快照；所有属性在同一处严格校验。
 *
 * @param current 当前完整图元
 * @param patch 声明式补丁
 * @param anchors 已解析的持久锚点（缺省表示不改几何）
 * @returns 合并后的完整图元，由文档归一化后提交
 */
export function applyDrawingInputPatch(
  current: DrawingObject,
  patch: UpdateDrawingPatch,
  anchors?: ReadonlyArray<PersistedDrawingAnchor>,
): DrawingObject {
  const kind = current.kind
  const params =
    patch.params === undefined
      ? current.params
      : parseDrawingParams(kind, { ...current.params, ...patch.params })
  const nextLabels =
    patch.labels === undefined
      ? current.labels
      : applyDrawingLabelsPatch(kind, params, current.labels, patch.labels)
  const nextText =
    patch.text === undefined ? current.text : parseDrawingText(kind, current.text, patch.text)
  return {
    ...current,
    ...(anchors === undefined ? {} : { anchors: [...anchors] }),
    ...(patch.style === undefined ? {} : { style: { ...current.style, ...patch.style } }),
    ...(patch.params === undefined ? {} : { params }),
    ...(patch.labels === undefined ? {} : { labels: nextLabels }),
    ...(patch.text === undefined ? {} : { text: nextText }),
    ...(patch.visible === undefined
      ? {}
      : { visible: requireBoolean(kind, patch.visible, 'visible') }),
    ...(patch.locked === undefined ? {} : { locked: requireBoolean(kind, patch.locked, 'locked') }),
    ...(patch.zIndex === undefined
      ? {}
      : { zIndex: requireFiniteNumber(kind, patch.zIndex, 'zIndex') }),
    ...(patch.timeframeVisibility === undefined
      ? {}
      : { timeframeVisibility: parseTimeframeVisibility(kind, patch.timeframeVisibility) }),
  }
}
