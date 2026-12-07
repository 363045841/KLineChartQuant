/** Scalar drawing parameters derive their defaults, validation and editor from one declaration. */
import type { DrawingStrokeStyle } from '@363045841yyt/klinechart-plot-contracts'
import { DRAWING_STROKE_STYLES } from '@363045841yyt/klinechart-plot-contracts'
import type { SettingField } from '@/foundation/settings/index.js'
import { periodMs } from '@/foundation/time/period.js'
import { invalidDrawingParams } from './base.js'
import { DRAWING_SETTING_TAB } from './settings.js'
import { DRAWING_LINE_STYLE_OPTIONS } from './style.js'
import type { TypedParamsCodec } from './types.js'

type Field = Omit<SettingField, 'path' | 'kind'>
type ScalarParam = Field & (
  | { kind: 'number'; defaultValue: number; integer?: boolean; exclusiveMin?: number }
  | { kind: 'boolean'; defaultValue: boolean }
  | { kind: 'lineStyle'; defaultValue: DrawingStrokeStyle }
  | { kind: 'color' | 'text' | 'select'; defaultValue: string }
  /** 周期选择：选项由数据源能力在读取设置时提供，声明里不保存档位列表。 */
  | { kind: 'period'; defaultValue: string }
)
type ParamValues<T extends Record<string, ScalarParam>> = {
  -readonly [K in keyof T]: T[K] extends { kind: 'select'; options: readonly { value: infer V }[] } ? V :
    T[K] extends { kind: 'lineStyle' } ? DrawingStrokeStyle :
    T[K]['defaultValue'] extends number ? number :
    T[K]['defaultValue'] extends boolean ? boolean : string
}

export function defineParams<const T extends Record<string, ScalarParam>>(
  kind: string,
  definitions: T,
): TypedParamsCodec<ParamValues<T>> {
  const entries = Object.entries(definitions)
  const defaults = () => Object.fromEntries(entries.map(([key, field]) => [key, field.defaultValue])) as ParamValues<T>
  const fields = entries.map(([key, { defaultValue: _default, ...field }]) => {
    const { integer: _integer, exclusiveMin: _exclusiveMin, ...setting } = field as typeof field & { integer?: boolean; exclusiveMin?: number }
    return {
      path: `params.${key}`,
      tab: DRAWING_SETTING_TAB.params,
      ...setting,
      // 周期字段渲染成下拉；具体选项由宿主按数据源能力注入。
      ...(setting.kind === 'period' ? { kind: 'select' as const } : {}),
      // 线型没有逐字段选项：面板与校验共用样式目录里的同一份值表。
      ...(setting.kind === 'lineStyle' ? { options: DRAWING_LINE_STYLE_OPTIONS } : {}),
    } as SettingField
  })
  return {
    defaults,
    fields: () => fields,
    parse(raw) {
      const values: Record<string, unknown> = {}
      for (const [key, field] of entries) {
        const value = raw[key] === undefined ? field.defaultValue : raw[key]
        let valid: boolean
        switch (field.kind) {
          case 'number':
            valid = typeof value === 'number' && Number.isFinite(value) &&
              value >= (field.min ?? -Infinity) && value <= (field.max ?? Infinity) &&
              value > (field.exclusiveMin ?? -Infinity) &&
              (!field.integer || Number.isInteger(value))
            break
          case 'boolean': valid = typeof value === 'boolean'; break
          case 'lineStyle':
            valid = typeof value === 'string' && DRAWING_STROKE_STYLES.some((style) => style === value)
            break
          case 'select': valid = field.options?.some((option) => option.value === value) === true; break
          case 'period':
            valid = typeof value === 'string' && (value === 'auto' || periodMs(value) > 0)
            break
          case 'color': valid = typeof value === 'string' && value.length > 0; break
          case 'text': valid = typeof value === 'string'; break
        }
        if (!valid) invalidDrawingParams(kind, `${key} has an invalid value.`)
        values[key] = value
      }
      return values as ParamValues<T>
    },
  }
}
