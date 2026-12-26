/** 参数字段校验：声明派生约束，输入严格、持久化兼容。 */
import { describe, expect, it } from 'vitest'
import { GENERIC_ERROR_CODES, KLineChartError } from '@/errors.js'
import { defineParams } from '../params.js'
import { requireDrawingType } from '../registry.js'

const CODEC = defineParams('test-kind', {
  enabled: { label: '启用', kind: 'boolean', defaultValue: true },
  sigma: { label: '倍数', kind: 'number', defaultValue: 2, exclusiveMin: 0, max: 10 },
  count: { label: '数量', kind: 'number', defaultValue: 2, min: 1, max: 4, integer: true },
  side: {
    label: '方向',
    kind: 'select',
    defaultValue: 'high',
    options: [
      { value: 'high', label: '高' },
      { value: 'low', label: '低' },
    ],
  },
  line: { label: '线型', kind: 'lineStyle', defaultValue: 'solid' },
  timeframe: { label: '周期', kind: 'period', defaultValue: 'auto' },
  color: { label: '颜色', kind: 'color', defaultValue: '#fff' },
  title: { label: '标题', kind: 'text', defaultValue: 'x' },
})

/** 捕获领域错误；未抛错直接让用例失败。 */
function fail(run: () => unknown): KLineChartError {
  try {
    run()
  } catch (error) {
    if (error instanceof KLineChartError) return error
    throw error
  }
  throw new Error('Expected validation to fail.')
}

describe('drawing params validation', () => {
  it('字段声明、默认值与解析字段一致', () => {
    expect(CODEC.fields().map((field) => field.path)).toEqual(
      Object.keys(CODEC.defaults()).map((key) => `params.${key}`),
    )
    expect(CODEC.parse({})).toEqual(CODEC.defaults())
    expect(CODEC.parse({ enabled: false, sigma: 1.5, count: 3, side: 'low' })).toMatchObject({
      enabled: false,
      sigma: 1.5,
      count: 3,
      side: 'low',
    })
  })

  it.each([
    ['boolean', { enabled: 'yes' }, 'enabled', 'a boolean (true or false)'],
    ['number 整数范围', { count: 2.5 }, 'count', 'an integer that is at least 1 and at most 4'],
    [
      'number 开区间与上界',
      { sigma: 0 },
      'sigma',
      'a finite number that is greater than 0 and at most 10',
    ],
    ['select', { side: 'middle' }, 'side', 'one of high, low'],
    ['lineStyle', { line: 'double' }, 'line', 'one of solid, dashed, dotted'],
    [
      'period',
      { timeframe: 'bad' },
      'timeframe',
      "'auto' or a valid period string (for example '15')",
    ],
    ['color', { color: '' }, 'color', 'a non-empty color string'],
    ['text', { title: 1 }, 'title', 'a string'],
  ] as const)('非法标量值：%s', (_, raw, field, expected) => {
    const error = fail(() => CODEC.parse(raw))
    expect(error.code).toBe(GENERIC_ERROR_CODES.INVALID_PARAM)
    expect(error.message).toBe(`Parameter '${field}' for 'test-kind' must be ${expected}.`)
    expect(error.details).toEqual({ kind: 'test-kind', field })
  })

  it('持久化解析忽略未知字段，外部输入严格拒绝', () => {
    const type = requireDrawingType('fib-retracement')
    const persisted = type.params.parse({
      levels: [{ ratio: 0.5, color: '#fff', enabled: true, future: true }],
      future: true,
    })
    expect(persisted.levels).toEqual([{ ratio: 0.5, color: '#fff', enabled: true }])

    expect(
      fail(() =>
        (type.params.parseInput ?? type.params.parse)({
          levels: [{ ratio: 0.5, color: '#fff', enabled: true, future: true }],
        }),
      ).message,
    ).toMatch(/Unknown field 'future' in levels\[0\]\. Allowed fields: ratio, color, enabled\./)
  })

  it.each([
    [
      '颜色类型错误',
      'fib-retracement',
      { ratio: 0.5, color: '', enabled: true },
      /Parameter 'levels\[0\]\.color'.*non-empty color string/,
    ],
    [
      '带文字档位缺少 label',
      'gann-box',
      { ratio: 0.5, color: '#fff', enabled: true },
      /Parameter 'levels\[0\]\.label'.*must be a string/,
    ],
  ] as const)('档位字段校验：%s', (_, kind, level, pattern) => {
    const type = requireDrawingType(kind)
    expect(fail(() => type.params.parseInput?.({ levels: [level] })).message).toMatch(pattern)
  })
})
