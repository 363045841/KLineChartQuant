/** 轴标签布局：所有底色块统一避让、边界约束与时间轴水平避让。 */
import { describe, expect, it } from 'vitest'
import { layoutTimeAxisLabels, layoutValueAxisLabels } from '../impl/layout.js'
import type { TimeAxisLabel, ValueAxisLabel } from '../types.js'
import { createTimeAxisColumn, createValueAxisColumn } from './helpers.js'

/** 带底色值标签。 */
function box(value: number, extra: Partial<ValueAxisLabel> = {}): ValueAxisLabel {
  return { kind: 'value', axisId: 'price', value, background: '#f00', ...extra }
}

/** 纯文字刻度。 */
function tick(value: number): ValueAxisLabel {
  return { kind: 'value', axisId: 'price', value }
}

/** 时间轴底色块。 */
function timeBox(index: number, extra: Partial<TimeAxisLabel> = {}): TimeAxisLabel {
  return { kind: 'time', index, text: '09:30', background: '#00f', ...extra }
}

/** 值轴底色块的纵向中心。 */
function boxCenters(placed: ReturnType<typeof layoutValueAxisLabels>): number[] {
  return placed
    .filter((label) => label.box !== null)
    .map((label) => label.box!.y + label.box!.height / 2)
    .sort((a, b) => a - b)
}

/** 值轴底色块的纵向区间。 */
function boxIntervals(placed: ReturnType<typeof layoutValueAxisLabels>) {
  return placed
    .filter((label) => label.box !== null)
    .map((label) => ({ top: label.box!.y, bottom: label.box!.y + label.box!.height }))
}

describe('值轴布局', () => {
  it('锚点超出内容区的标签直接隐藏，不做边缘吸附', () => {
    const placed = layoutValueAxisLabels([box(5), box(25)], createValueAxisColumn())
    expect(placed).toHaveLength(1)
    expect(placed[0]?.text[0]?.text).toBe('5.00')
  })

  it('不同来源的底色块走同一避让规则，混排行高也保持分离', () => {
    const placed = layoutValueAxisLabels(
      [
        box(10, { note: '04:59' }),
        box(10.1, { background: '#29f' }),
        box(10.2, { background: '#fa0' }),
      ],
      createValueAxisColumn(),
    )
    const intervals = boxIntervals(placed).sort((a, b) => a.top - b.top)
    expect(intervals).toHaveLength(3)
    for (let index = 1; index < intervals.length; index++) {
      expect(intervals[index]!.top).toBeGreaterThanOrEqual(intervals[index - 1]!.bottom)
    }
  })

  it('同锚点的两个底色块围绕锚点对称分离', () => {
    const placed = layoutValueAxisLabels([box(10), box(10)], createValueAxisColumn())
    expect(boxCenters(placed)).toEqual([92, 108])
  })

  it.each([
    {
      label: '顶部边界',
      values: [0, 0.1, 0.2],
      contentBottom: 200,
      expected: [8, 24, 40],
    },
    {
      label: '底部边界',
      values: [19.8, 19.9, 20],
      contentBottom: 200,
      expected: [160, 176, 192],
    },
  ])('$label 夹紧后不塌缩重叠', ({ values, contentBottom, expected }) => {
    const placed = layoutValueAxisLabels(
      values.map((value) => box(value)),
      createValueAxisColumn({ contentBottom }),
    )
    expect(boxCenters(placed)).toEqual(expected)
  })

  it('容量不足时保留离中线最近的标签并隐藏其余，不产生重叠', () => {
    const placed = layoutValueAxisLabels(
      [
        box(0.1, { background: '#a00' }),
        box(1, { background: '#0a0' }),
        box(1.9, { background: '#00a' }),
      ],
      createValueAxisColumn({ contentBottom: 20 }),
    )
    expect(placed).toHaveLength(1)
    expect(placed[0]?.box).toMatchObject({ color: '#0a0', y: 2, height: 16 })
  })

  it('纯文字刻度保留锚点，后绘的底色块可覆盖它', () => {
    const placed = layoutValueAxisLabels([tick(10), box(10)], createValueAxisColumn())
    const textLabel = placed.find((label) => label.box === null)
    const boxLabel = placed.find((label) => label.box !== null)
    expect(textLabel?.text[0]?.y).toBe(100)
    expect(boxLabel?.box?.y).toBe(92)
    expect(placed.indexOf(textLabel!)).toBeLessThan(placed.indexOf(boxLabel!))
  })
})

describe('时间轴布局', () => {
  it('刻度避开画布两端留白，底色块按文本宽度铺满轴高', () => {
    const placed = layoutTimeAxisLabels(
      [
        { kind: 'time', index: 0, text: '0' },
        { kind: 'time', index: 10, text: '10' },
        { kind: 'time', index: 20, text: '20' },
      ],
      createTimeAxisColumn(),
    )
    expect(placed.map((label) => label.text[0]?.x)).toEqual([100])
  })

  it('时间轴底色块夹在可视区内并铺满轴高', () => {
    const placed = layoutTimeAxisLabels([timeBox(0)], createTimeAxisColumn())
    const label = placed[0]!
    expect(label.box?.x).toBe(0)
    expect(label.box?.y).toBe(0)
    expect(label.box?.height).toBe(24)
    expect(label.box?.width).toBeGreaterThan(0)
    expect(label.text[0]?.y).toBe(12)
  })

  it('时间轴底色块按统一规则水平避让，不重叠且不越出可视区', () => {
    const placed = layoutTimeAxisLabels(
      [timeBox(15), timeBox(16), timeBox(17)],
      createTimeAxisColumn(200),
    )
    const boxes = placed.flatMap((label) => (label.box === null ? [] : [label.box]))
    expect(boxes).toHaveLength(3)
    const sorted = [...boxes].sort((a, b) => a.x - b.x)
    expect(sorted[0]!.x).toBeGreaterThanOrEqual(0)
    expect(sorted[sorted.length - 1]!.x + sorted[sorted.length - 1]!.width).toBeLessThanOrEqual(200)
    for (let index = 1; index < sorted.length; index++) {
      expect(sorted[index]!.x).toBeGreaterThanOrEqual(sorted[index - 1]!.x + sorted[index - 1]!.width)
    }
  })
})
