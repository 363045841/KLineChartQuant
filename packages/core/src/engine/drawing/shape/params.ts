/**
 * 标量图元参数：字段声明、默认值、校验规则与错误描述都从同一份定义派生。
 *
 * 新增参数只声明一次 `ScalarParam`，设置面板字段与写入解析自动同源，
 * 不存在手写校验分支和第二份范围表。
 */
import type { DrawingStrokeStyle } from '@363045841yyt/klinechart-plot-contracts'
import type { SettingField } from '@/foundation/settings/index.js'
import { periodMs } from '@/foundation/time/period.js'
import { invalidDrawingParamValue } from './base.js'
import { DRAWING_SETTING_TAB } from './settings.js'
import { DRAWING_LINE_STYLE_OPTIONS } from './style.js'
import type { TypedParamsCodec } from './types.js'

type Field = Omit<SettingField, 'path' | 'kind'>
type ScalarParam = Field &
  (
    | { kind: 'number'; defaultValue: number; integer?: boolean; exclusiveMin?: number }
    | { kind: 'boolean'; defaultValue: boolean }
    | { kind: 'lineStyle'; defaultValue: DrawingStrokeStyle }
    | { kind: 'color' | 'text' | 'select'; defaultValue: string }
    /** 周期选择：选项由数据源能力在读取设置时提供，声明里不保存档位列表。 */
    | { kind: 'period'; defaultValue: string }
  )
type ParamValues<T extends Record<string, ScalarParam>> = {
  -readonly [K in keyof T]: T[K] extends { kind: 'select'; options: readonly { value: infer V }[] }
    ? V
    : T[K] extends { kind: 'lineStyle' }
      ? DrawingStrokeStyle
      : T[K]['defaultValue'] extends number
        ? number
        : T[K]['defaultValue'] extends boolean
          ? boolean
          : string
}

/** 单个标量参数的校验器与期望描述，两者由同一定义生成。 */
interface ScalarRule {
  readonly expected: string
  readonly accepts: (value: unknown) => boolean
}

/** 数值约束短语：整数、范围、上下界都从字段声明生成。 */
function describeNumberConstraint(field: Extract<ScalarParam, { kind: 'number' }>): string {
  const base = field.integer === true ? 'an integer' : 'a finite number'
  const bounds: string[] = []
  if (field.min !== undefined) bounds.push(`at least ${field.min}`)
  if (field.exclusiveMin !== undefined) bounds.push(`greater than ${field.exclusiveMin}`)
  if (field.max !== undefined) bounds.push(`at most ${field.max}`)
  return bounds.length === 0 ? base : `${base} that is ${bounds.join(' and ')}`
}

/** 从声明生成校验规则与 expected 文案；任何 kind 都必须同时给出两者。 */
function scalarRule(field: ScalarParam): ScalarRule {
  switch (field.kind) {
    case 'boolean':
      return {
        expected: 'a boolean (true or false)',
        accepts: (value) => typeof value === 'boolean',
      }
    case 'number': {
      const expected = describeNumberConstraint(field)
      return {
        expected,
        accepts: (value) =>
          typeof value === 'number' &&
          Number.isFinite(value) &&
          value >= (field.min ?? -Infinity) &&
          value <= (field.max ?? Infinity) &&
          value > (field.exclusiveMin ?? -Infinity) &&
          (field.integer !== true || Number.isInteger(value)),
      }
    }
    case 'lineStyle': {
      const values = DRAWING_LINE_STYLE_OPTIONS.map((option) => option.value)
      return {
        expected: `one of ${values.join(', ')}`,
        accepts: (value) => typeof value === 'string' && values.some((option) => option === value),
      }
    }
    case 'select': {
      const values = field.options?.map((option) => option.value) ?? []
      return {
        expected: values.length === 0 ? 'a declared option value' : `one of ${values.join(', ')}`,
        accepts: (value) => typeof value === 'string' && values.some((option) => option === value),
      }
    }
    case 'period':
      return {
        expected: "'auto' or a valid period string (for example '15')",
        accepts: (value) => {
          if (typeof value !== 'string') return false
          if (value === 'auto') return true
          try {
            return periodMs(value) > 0
          } catch {
            return false
          }
        },
      }
    case 'color':
      return {
        expected: 'a non-empty color string',
        accepts: (value) => typeof value === 'string' && value.length > 0,
      }
    case 'text':
      return {
        expected: 'a string',
        accepts: (value) => typeof value === 'string',
      }
  }
}

/**
 * 定义一组标量参数：fields / defaults / parse 共用同一份声明与规则。
 *
 * @param kind 图元种类，用于错误消息
 * @param definitions 参数声明表
 * @returns 完整的类型化参数 codec
 */
export function defineParams<const T extends Record<string, ScalarParam>>(
  kind: string,
  definitions: T,
): TypedParamsCodec<ParamValues<T>> {
  const entries = Object.entries(definitions).map(([key, definition]) => ({
    key,
    definition,
    rule: scalarRule(definition),
  }))
  const defaults = () =>
    Object.fromEntries(
      entries.map(({ key, definition }) => [key, definition.defaultValue]),
    ) as ParamValues<T>
  const fields = entries.map(({ key, definition }) => {
    const { defaultValue: _default, ...field } = definition
    const {
      integer: _integer,
      exclusiveMin: _exclusiveMin,
      ...setting
    } = field as typeof field & {
      integer?: boolean
      exclusiveMin?: number
    }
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
  const parse = (raw: Readonly<Record<string, unknown>>): ParamValues<T> => {
    const values: Record<string, unknown> = {}
    for (const { key, definition, rule } of entries) {
      const value = raw[key] === undefined ? definition.defaultValue : raw[key]
      if (!rule.accepts(value)) invalidDrawingParamValue(kind, key, rule.expected)
      values[key] = value
    }
    return values as ParamValues<T>
  }
  return {
    defaults,
    fields: () => fields,
    parse,
    parseInput: parse,
  }
}
