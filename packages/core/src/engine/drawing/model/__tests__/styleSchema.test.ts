/** 样式声明唯一性：设置字段与约束必须来自同一份 catalog。 */

import { describe, expect, it } from 'vitest'
import {
  DRAWING_KIND_VALUES,
  DRAWING_STYLE_FIELDS,
  drawingKindSettings,
  requireDrawingType,
} from '../../index'
import { resolveDrawingStyle } from '../../shape/style'

describe('drawing style schema', () => {
  it.each(DRAWING_KIND_VALUES)('%s 的设置字段来自样式 catalog', (kind) => {
    const spec = requireDrawingType(kind).styleSpec()
    const defaults = spec.defaults()
    const styleFields = drawingKindSettings(kind).fields.filter((field) =>
      field.path.startsWith('style.'),
    )

    expect(styleFields.map((field) => field.path)).toEqual(
      spec.fields.map((field) => `style.${field.path}`),
    )
    for (const [index, field] of spec.fields.entries()) {
      const setting = styleFields[index]!
      expect(DRAWING_STYLE_FIELDS[field.path]).toBe(field)
      expect(setting.kind).toBe(field.kind)
      expect(defaults[field.path]).toBeDefined()
      if (field.kind === 'number') {
        expect(setting).toMatchObject({ min: field.min, max: field.max, step: field.step })
      }
      if (field.kind === 'lineStyle' || field.kind === 'select') {
        expect(setting.options).toEqual(field.options)
      }
    }
  })

  it('合并样式时补齐目录默认值，并保留显式值', () => {
    const spec = requireDrawingType('trend-line').styleSpec()
    expect(resolveDrawingStyle(spec, { stroke: '#123456' })).toMatchObject({
      stroke: '#123456',
      strokeWidth: 1,
      strokeStyle: 'solid',
      arrow: 'none',
      fontSize: 12,
      bold: false,
      italic: false,
    })
    expect(
      resolveDrawingStyle(spec, { stroke: '#123456', fontSize: 20, bold: true }),
    ).toMatchObject({ fontSize: 20, bold: true })
  })
})
