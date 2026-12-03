/** 折线原语的文字输出：开放轮廓携带标签时，描边之后按包围盒中心绘制文字。 */

import { describe, expect, it } from 'vitest'
import { createDrawingPrimitiveBuilder } from '../impl/primitiveRendererSet'

/** 任意实色手柄填充；用例只关心文字命令。 */
const HANDLE_FILL = '#101010'

describe('polyline primitive', () => {
  it('labels the path after the stroke command', () => {
    const commands = createDrawingPrimitiveBuilder(HANDLE_FILL).polyline({
      kind: 'polyline',
      points: [
        { x: 0, y: 100 },
        { x: 100, y: 0 },
        { x: 200, y: 100 },
      ],
      closed: false,
      text: { text: '圆弧', position: 'center' },
      style: { stroke: '#2962ff' },
    })

    expect(commands[0]?.kind).toBe('stroke')
    const label = commands[1]
    expect(label).toMatchObject({ kind: 'text', text: '圆弧', x: 100 })
    if (label?.kind !== 'text') throw new Error('text command missing')
    // 中线基线锚点：单行文字以包围盒中心为视觉中心。
    expect(label.y).toBeCloseTo(50 - (12 * 1.2) / 2)
  })

  it('omits text when the path has no label', () => {
    const commands = createDrawingPrimitiveBuilder(HANDLE_FILL).polyline({
      kind: 'polyline',
      points: [
        { x: 0, y: 0 },
        { x: 10, y: 10 },
      ],
      closed: false,
      style: { stroke: '#2962ff' },
    })
    expect(commands).toHaveLength(1)
  })
})
