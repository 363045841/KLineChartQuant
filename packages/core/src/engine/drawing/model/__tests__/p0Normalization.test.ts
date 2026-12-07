/** P0 文档边界：Position 两锚点派生与 Fib 旧档位归一化。 */

import { describe, expect, it } from 'vitest'
import { migrateDrawingsV7 } from '../impl/migrateDrawingsV7'
import { createDrawingDocumentFixture } from '../../__tests__/helpers/drawingDocumentFixture'

const STYLE = { stroke: '#2962ff', strokeWidth: 1, strokeStyle: 'solid' as const }

describe('P0 drawing document boundary', () => {
  it('position 由两个输入锚点派生 1:2 的 stop', () => {
    const { document } = createDrawingDocumentFixture()
    const drawing = document.createDrawing({
      kind: 'position',
      paneId: 'main',
      anchors: [
        { timestamp: 1_000, price: 100 },
        { timestamp: 2_000, price: 110 },
      ],
      style: STYLE,
    })
    expect(drawing.anchors).toHaveLength(3)
    expect(drawing.anchors[1]).toMatchObject({
      type: 'point',
      time: 2_000,
      price: 95,
    })
  })

  it('导入时把 stop 的时间归一化为 target 的时间', () => {
    const { document } = createDrawingDocumentFixture()
    document.replaceDrawings([
      {
        id: 'position',
        kind: 'position',
        paneId: 'main',
        visible: true,
        anchors: [
          { id: 'entry', type: 'point', time: 1_000, price: 100 },
          { id: 'stop', type: 'point', time: 500, price: 95 },
          { id: 'target', type: 'point', time: 2_000, price: 110 },
        ],
        params: {},
        style: STYLE,
      },
    ])
    const [drawing] = document.listCurrentDrawings()
    expect(drawing?.anchors[1]).toMatchObject({ time: 2_000, price: 95 })
  })

  it('导入时把矩形四角归一化为共享的行列坐标', () => {
    const { document } = createDrawingDocumentFixture()
    document.replaceDrawings([
      {
        id: 'rectangle',
        kind: 'rectangle',
        paneId: 'main',
        visible: true,
        anchors: [
          { id: 'topLeft', type: 'point', time: 1_000, price: 100 },
          { id: 'topRight', type: 'point', time: 2_000, price: 120 },
          { id: 'bottomRight', type: 'point', time: 3_000, price: 90 },
          { id: 'bottomLeft', type: 'point', time: 4_000, price: 80 },
        ],
        params: {},
        style: STYLE,
      },
    ])
    const [drawing] = document.listCurrentDrawings()
    expect(drawing?.anchors.map((anchor) => [anchor.time, anchor.price])).toEqual([
      [1_000, 100],
      [2_000, 100],
      [2_000, 80],
      [1_000, 80],
    ])
  })

  it('创建新图元时拒绝旧 Fib number[] 档位', () => {
    const { document } = createDrawingDocumentFixture()
    expect(() =>
      document.createDrawing({
        kind: 'fib-retracement',
        paneId: 'main',
        anchors: [
          { timestamp: 1_000, price: 100 },
          { timestamp: 2_000, price: 110 },
        ],
        params: { levels: [0, 0.5] },
        style: STYLE,
      }),
    ).toThrow(/must be an object/)
  })

  it('旧 Fib number[] 档位由文档迁移器升级，再进入当前文档', () => {
    const { document } = createDrawingDocumentFixture()
    const legacy = {
      id: 'legacy-fib',
      kind: 'fib-retracement' as const,
      paneId: 'main',
      visible: true,
      anchors: [
        { id: 'a', type: 'point' as const, time: 1_000, price: 100 },
        { id: 'b', type: 'point' as const, time: 2_000, price: 110 },
      ],
      params: { levels: [0, 0.5] },
      style: STYLE,
    }
    document.replaceDrawings(migrateDrawingsV7({ drawings: [legacy] }).drawings)
    const [drawing] = document.listCurrentDrawings()
    expect(drawing?.params.levels).toHaveLength(2)
    expect(drawing?.params.levels).toEqual([
      expect.objectContaining({ ratio: 0, enabled: true }),
      expect.objectContaining({ ratio: 0.5, enabled: true }),
    ])
  })
})
