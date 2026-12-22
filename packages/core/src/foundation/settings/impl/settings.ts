/**
 * 通用设置工具：路径读写、条件显隐、页签推导、多选交集与混合值。
 *
 * 这里只处理声明与值，不认识任何具体设置域；领域绑定负责把 patch 校验成自己的模型。
 */

import { GENERIC_ERROR_CODES, KLineChartError } from '@/errors.js'
import {
  MIXED,
  type SettingField,
  type SettingsSchema,
  type SettingsTab,
  type SettingsValues,
} from '../types.js'

/** 没有显式 tab 的字段归入的默认页签。 */
const DEFAULT_SETTING_TAB = '设置'

/** 按点路径读取值；路径不存在时返回 undefined。 */
export function readSettingPath(source: unknown, path: string): unknown {
  let current: unknown = source
  for (const key of path.split('.')) {
    if (current === null || typeof current !== 'object') return undefined
    current = (current as Record<string, unknown>)[key]
  }
  return current
}

/** 按点路径写入值；中间对象缺失时创建，已有非对象中间值直接报错。 */
export function writeSettingPath(
  target: Record<string, unknown>,
  path: string,
  value: unknown,
): void {
  const keys = path.split('.')
  if (keys.some((key) => key.length === 0)) {
    throw new KLineChartError(GENERIC_ERROR_CODES.INVALID_PARAM, `Invalid setting path '${path}'.`)
  }
  let current = target
  for (let index = 0; index < keys.length - 1; index += 1) {
    const key = keys[index]!
    const next = current[key]
    if (next === undefined) {
      current[key] = {}
    } else if (next === null || typeof next !== 'object' || Array.isArray(next)) {
      throw new KLineChartError(
        GENERIC_ERROR_CODES.INVALID_PARAM,
        `Setting path '${path}' crosses a non-object value at '${key}'.`,
      )
    }
    current = current[key] as Record<string, unknown>
  }
  current[keys[keys.length - 1]!] = value
}

/** 条件是否满足；没有条件即始终显示。 */
export function settingVisible(field: Pick<SettingField, 'when'>, values: SettingsValues): boolean {
  if (!field.when || field.when.length === 0) return true
  return field.when.every((condition) => {
    const current = values[condition.path]
    return condition.in.some((candidate) => candidate === current)
  })
}

/**
 * 按当前轴状态标注设置可用性：仅在对数价格轴下可用的字段，在非对数轴时标记为 disabled。
 * 只影响编辑入口，不删除值；参数解析侧复用同一份 `requiresLogScale` 声明。
 */
export function withAxisAvailability(
  reading: SettingsReading,
  context: { readonly logScale: boolean },
): SettingsReading {
  if (context.logScale) return reading
  if (!reading.schema.fields.some((field) => field.requiresLogScale === true)) return reading
  return {
    ...reading,
    schema: {
      ...reading.schema,
      fields: reading.schema.fields.map((field) =>
        field.requiresLogScale === true ? { ...field, disabled: true } : field,
      ),
    },
  }
}

/** 按字段声明顺序推导页签；没有显式 tab 的字段归入默认页。 */
export function settingTabs(fields: readonly SettingField[]): readonly SettingsTab[] {
  const tabs: SettingsTab[] = []
  for (const field of fields) {
    const id = field.tab ?? DEFAULT_SETTING_TAB
    if (!tabs.some((tab) => tab.id === id)) tabs.push({ id, label: id })
  }
  return tabs
}

/** 取某个页签下的字段，保持声明顺序。 */
export function fieldsForTab(
  fields: readonly SettingField[],
  tab: string,
): readonly SettingField[] {
  return fields.filter((field) => (field.tab ?? DEFAULT_SETTING_TAB) === tab)
}

/** 多选时取所有 schema 共有的可批量字段；顺序与类型以首个 schema 为准。 */
export function sharedSettingFields(schemas: readonly SettingsSchema[]): readonly SettingField[] {
  const first = schemas[0]
  if (!first) return []
  const sharedPaths = new Set(
    first.fields.filter((field) => field.batchable !== false).map((field) => field.path),
  )
  const firstByPath = new Map(
    first.fields.filter((field) => field.batchable !== false).map((field) => [field.path, field]),
  )
  for (const schema of schemas.slice(1)) {
    const own = new Map(
      schema.fields
        .filter((field) => field.batchable !== false)
        .map((field) => [field.path, field]),
    )
    for (const path of sharedPaths) {
      const candidate = own.get(path)
      if (!candidate || candidate.kind !== firstByPath.get(path)?.kind) sharedPaths.delete(path)
    }
  }
  return first.fields.filter((field) => sharedPaths.has(field.path))
}

/** 结构相等：设置值可能包含档位、坐标等数组，按 JSON 比较。 */
export function settingValuesEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true
  return JSON.stringify(a) === JSON.stringify(b)
}

/** 从多个目标读同一份 schema：全部一致取原值，否则记为混合。 */
export interface SettingsReading {
  readonly schema: SettingsSchema
  readonly values: SettingsValues
  readonly mixed: ReadonlySet<string>
}

/** 没有可编辑目标时的共享空声明；调用方只读复用，避免每处重复构造。 */
export const EMPTY_SETTINGS_READING: SettingsReading = Object.freeze({
  schema: Object.freeze({ fields: Object.freeze([]) }),
  values: Object.freeze({}),
  mixed: new Set<string>(),
})

/** 逐个字段读取多个目标，产出声明、当前值与混合路径集合。 */
export function readSettings(
  schema: SettingsSchema,
  read: (path: string, index: number) => unknown,
  count: number,
): SettingsReading {
  const values: Record<string, unknown> = {}
  const mixed = new Set<string>()
  for (const field of schema.fields) {
    if (count === 0) {
      values[field.path] = undefined
      continue
    }
    const first = read(field.path, 0)
    let same = true
    for (let index = 1; index < count; index += 1) {
      if (!settingValuesEqual(first, read(field.path, index))) {
        same = false
        break
      }
    }
    values[field.path] = same ? first : MIXED
    if (!same) mixed.add(field.path)
  }
  return { schema, values, mixed }
}
