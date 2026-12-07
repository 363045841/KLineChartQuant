/** 轴可用性：仅在对数轴下可用的字段在非对数轴时标记为 disabled，值不删除。 */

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

/** 一份带“仅对数轴可用”字段的读取结果。 */
function reading(): SettingsReading {
  return {
    schema: { fields: [logField, styleField] },
    values: { 'params.logScale': true, 'style.stroke': '#fff' },
    mixed: new Set(),
  }
}

describe('withAxisAvailability', () => {
  it('对数轴下不改字段', () => {
    const result = withAxisAvailability(reading(), { logScale: true })
    expect(result.schema.fields[0]?.disabled).toBeUndefined()
    expect(result.values['params.logScale']).toBe(true)
  })

  it('非对数轴下把受限字段标记为 disabled，保留已存值', () => {
    const result = withAxisAvailability(reading(), { logScale: false })
    expect(result.schema.fields[0]).toMatchObject({ disabled: true })
    expect(result.schema.fields[1]?.disabled).toBeUndefined()
    expect(result.values['params.logScale']).toBe(true)
  })

  it('没有受限字段时原样返回', () => {
    const plain: SettingsReading = {
      schema: { fields: [styleField] },
      values: {},
      mixed: new Set(),
    }
    expect(withAxisAvailability(plain, { logScale: false })).toBe(plain)
  })
})
