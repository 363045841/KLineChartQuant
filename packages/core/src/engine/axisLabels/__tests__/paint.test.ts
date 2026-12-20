/** 轴列绘制：布局结果中的附注行与主行同色，只降低不透明度。 */
import { describe, expect, it, vi } from 'vitest'
import { createMockCanvasContext } from '@/engine/__tests__/helpers/renderTestKit'
import { layoutValueAxisLabels } from '../impl/layout.js'
import { paintAxisLabels } from '../impl/paint.js'
import type { ValueAxisLabel } from '../types.js'
import { createValueAxisColumn } from './helpers.js'

/** 记录每次 fillText 的文本与绘制时的 globalAlpha。 */
function recordPaintedTexts(ctx: ReturnType<typeof createMockCanvasContext>) {
  const painted: Array<{ text: string; alpha: number }> = []
  vi.mocked(ctx.fillText).mockImplementation((text) => {
    painted.push({ text, alpha: ctx.globalAlpha })
  })
  return painted
}

describe('paintAxisLabels', () => {
  it.each<{ label: string; note?: string; expected: Array<{ text: string; alpha: number }> }>([
    {
      label: '带附注的标签',
      note: '04:59',
      expected: [
        { text: '10.00', alpha: 1 },
        { text: '04:59', alpha: 0.7 },
      ],
    },
    {
      label: '单行标签',
      expected: [{ text: '10.00', alpha: 1 }],
    },
  ])('$label', ({ note, expected }) => {
    const label: ValueAxisLabel = {
      kind: 'value',
      axisId: 'price',
      value: 10,
      background: '#f00',
      ...(note === undefined ? {} : { note }),
    }
    const column = createValueAxisColumn()
    const ctx = createMockCanvasContext()
    const painted = recordPaintedTexts(ctx)
    paintAxisLabels(ctx, layoutValueAxisLabels([label], column), column.dpr)
    expect(painted).toEqual(expected)
  })
})
