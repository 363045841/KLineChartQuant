/** 值轴标签宽度估算：与布局/绘制共用同一份文本解析与格式化。 */
import { describe, expect, it } from 'vitest'
import { measureAxisLabels } from '../impl/measure.js'
import type { ValueAxisLabel, ValueAxisProjection } from '../types.js'

const projection: ValueAxisProjection = {
  yFor: (value) => value,
  textFor: (value, format) => (format === 'percent' ? `${value.toFixed(2)}%` : value.toFixed(2)),
}

/** 单条值标签。 */
function valueLabel(value: number, extra: Partial<ValueAxisLabel> = {}): ValueAxisLabel {
  return { kind: 'value', axisId: 'price', value, background: '#f00', ...extra }
}

const measure = (label: ValueAxisLabel): number => measureAxisLabels([label], projection)

describe('measureAxisLabels', () => {
  it.each<{ label: string; narrow: ValueAxisLabel; wide: ValueAxisLabel }>([
    { label: '宽度随文本增长', narrow: valueLabel(1), wide: valueLabel(123456.78) },
    {
      label: '两行标签取较宽一行',
      narrow: valueLabel(1),
      wide: valueLabel(1, { note: '12:34:56' }),
    },
    {
      label: '格式覆盖参与宽度计算',
      narrow: valueLabel(1234.5),
      wide: valueLabel(1234.5, { format: 'percent' }),
    },
  ])('$label', ({ narrow, wide }) => {
    expect(measure(wide)).toBeGreaterThan(measure(narrow))
  })
})
