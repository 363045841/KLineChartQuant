import { describe, expect, it } from 'vitest'
import {
  defaultLabelTarget,
  drawingLabelTargetName,
  drawingLabelTargets,
  normalizeDrawingLabels,
} from '../impl/drawingLabels.js'

/** 构造测试档位；Fib 只消费几何字段。 */
function level(ratio: number) {
  return { ratio, color: '#2962ff', enabled: true }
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

  it('keys Fibonacci labels to the level index, not the ratio', () => {
    const labels = { 'level:1': { text: 'Midpoint', position: 'end' } } as const
    expect(
      normalizeDrawingLabels('fib-retracement', labels, { levels: [level(0), level(0.5)] }),
    ).toEqual(labels)
    // 比例重排后索引身份不变：标签仍跟随第二个档位。
    expect(
      normalizeDrawingLabels('fib-retracement', labels, { levels: [level(0.5), level(0)] }),
    ).toEqual(labels)
    expect(normalizeDrawingLabels('fib-retracement', labels, { levels: [level(0)] })).toEqual({})
  })

  it('resolves a level target name from the current ratio', () => {
    expect(
      drawingLabelTargetName('fib-retracement', { levels: [level(0), level(0.618)] }, 'level:1'),
    ).toBe('0.618')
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
    expect(defaultLabelTarget('label')).toBeUndefined()
  })
})
