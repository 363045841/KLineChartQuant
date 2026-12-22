/** 轴可用性投影：对数轴字段按当前轴状态标注 disabled，保留已存值并复用无受限字段的读取结果。 */

import { describe, expect, it } from 'vitest'
import type { SettingField, SettingsReading } from '../index'
import { withAxisAvailability } from '../index'

const logField: SettingField = {
  path: 'params.logScale',
  label: '基于对数价格',
  kind: 'boolean',
  requiresLogScale: true,
}
const styleField: SettingField = { path: 'style.stroke', label: '颜色', kind: 'color' }

const CASES: ReadonlyArray<{
  readonly name: string
  readonly logScale: boolean
  readonly fields: ReadonlyArray<SettingField>
  readonly disabled: boolean | undefined
  readonly sameReference: boolean
}> = [
  {
    name: '对数轴不添加 disabled',
    logScale: true,
    fields: [logField, styleField],
    disabled: undefined,
    sameReference: true,
  },
  {
    name: '非对数轴禁用受限字段并保留已存值',
    logScale: false,
    fields: [logField, styleField],
    disabled: true,
    sameReference: false,
  },
  {
    name: '没有受限字段时直接复用读取结果',
    logScale: false,
    fields: [styleField],
    disabled: undefined,
    sameReference: true,
  },
]

/** 由字段表构造一份设置读取结果。 */
function reading(fields: ReadonlyArray<SettingField>): SettingsReading {
  return {
    schema: { fields },
    values: { 'params.logScale': true, 'style.stroke': '#fff' },
    mixed: new Set(),
  }
}

describe('withAxisAvailability', () => {
  it.each(CASES)('$name', ({ logScale, fields, disabled, sameReference }) => {
    const source = reading(fields)
    const result = withAxisAvailability(source, { logScale })
    expect(result === source).toBe(sameReference)
    const field = result.schema.fields.find((candidate) => candidate.path === 'params.logScale')
    if (field !== undefined) expect(field.disabled).toBe(disabled)
    expect(result.values['params.logScale']).toBe(true)
  })
})
