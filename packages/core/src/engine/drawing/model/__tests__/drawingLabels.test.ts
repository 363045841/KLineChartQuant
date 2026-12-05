import { describe, expect, it } from 'vitest'
import {
  defaultLabelTarget,
  drawingLabelTargets,
  normalizeDrawingLabels,
} from '../impl/drawingLabels.js'

/** 构造测试档位；标签目标是 ratio，字段必须完整。 */
function level(ratio: number) {
  return { ratio, color: '#2962ff', enabled: true, label: String(ratio) }
}

describe('drawing label targets', () => {
  it('exposes one target for a vertical line and semantic targets for a rectangle', () => {
    expect(drawingLabelTargets('vertical-line')).toEqual(['line'])
    expect(drawingLabelTargets('rectangle')).toEqual(['top', 'right', 'bottom', 'left', 'inside'])
  })

  it('every contour shape exposes an inside text target', () => {
    for (const kind of ['triangle', 'ellipse', 'circle', 'arc', 'curve', 'rotatedrect'] as const) {
      expect(drawingLabelTargets(kind)).toEqual(['inside'])
    }
  })

  it('keys Fibonacci labels to configured ratios across reordering', () => {
    const labels = { 'level:0.5': { text: 'Midpoint', position: 'end' } } as const
    const base = { levels: [level(0), level(0.5)] }
    expect(normalizeDrawingLabels('fib-retracement', labels, base)).toEqual(labels)
    expect(
      normalizeDrawingLabels('fib-retracement', labels, { levels: [level(0.5), level(0)] }),
    ).toEqual(labels)
    expect(
      normalizeDrawingLabels('fib-retracement', labels, { levels: [level(0), level(1)] }),
    ).toEqual({})
  })

  it('drops targets that the drawing kind does not define', () => {
    expect(
      normalizeDrawingLabels('vertical-line', {
        line: { text: 'Event', position: 'start' },
        inside: { text: 'Other target', position: 'center' },
      }),
    ).toEqual({ line: { text: 'Event', position: 'start' } })
  })

  it('defaults to the inside target for rectangles and the first target elsewhere', () => {
    expect(defaultLabelTarget('rectangle')).toBe('inside')
    expect(defaultLabelTarget('vertical-line')).toBe('line')
    expect(defaultLabelTarget('fib-retracement', { levels: [level(0), level(0.5)] })).toBe(
      'level:0',
    )
    expect(defaultLabelTarget('label')).toBe('inside')
  })
})
