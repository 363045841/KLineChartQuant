/** 共享坐标槽位：普通写入以源槽位为准，拖拽以被拖槽位为准。 */

import { describe, expect, it } from 'vitest'
import { DRAWING_KIND_VALUES } from '../../model/impl/drawingKindSpecs'
import type { PersistedDrawingAnchor } from '../../types'
import { requireDrawingType } from '../registry'
import { syncSharedAnchors } from '../sharedAnchors'

/** 构造点锚点，只声明用例关心的坐标。 */
function point(id: string, time: number, price: number): PersistedDrawingAnchor {
  return { id, type: 'point', time, price }
}

describe('syncSharedAnchors', () => {
  describe('position', () => {
    const spec = requireDrawingType('position').anchorSpec()
    const anchors = (stopTime: number, targetTime: number): PersistedDrawingAnchor[] => [
      point('entry', 500, 100),
      point('stop', stopTime, 90),
      point('target', targetTime, 120),
    ]

    it('普通写入以源槽位的时间为准', () => {
      const next = syncSharedAnchors(spec, anchors(2_000, 1_000))
      expect(next[1]?.time).toBe(1_000)
      expect(next[2]?.time).toBe(1_000)
    })

    it('拖 target 时同步 stop', () => {
      const next = syncSharedAnchors(spec, anchors(2_000, 1_500), 2)
      expect(next[1]?.time).toBe(1_500)
    })

    it('拖 stop 时反向同步 target', () => {
      const next = syncSharedAnchors(spec, anchors(1_500, 2_000), 1)
      expect(next[2]?.time).toBe(1_500)
    })

    it('拖 entry 不改变共享竖边', () => {
      const next = syncSharedAnchors(spec, anchors(2_000, 2_000), 0)
      expect(next[1]?.time).toBe(2_000)
      expect(next[2]?.time).toBe(2_000)
    })
  })

  describe('rectangle', () => {
    const spec = requireDrawingType('rectangle').anchorSpec()
    const anchors = (): PersistedDrawingAnchor[] => [
      point('topLeft', 100, 10),
      point('topRight', 200, 20),
      point('bottomRight', 300, 5),
      point('bottomLeft', 400, 1),
    ]

    it('普通写入把四角拉回共享的行列坐标', () => {
      const next = syncSharedAnchors(spec, anchors())
      expect(next.map((anchor) => [anchor.time, anchor.price])).toEqual([
        [100, 10],
        [200, 10],
        [200, 1],
        [100, 1],
      ])
    })

    it('拖右上角同时改左上角价格与右下角时间', () => {
      const next = syncSharedAnchors(spec, anchors(), 1)
      expect(next.map((anchor) => [anchor.time, anchor.price])).toEqual([
        [100, 20],
        [200, 20],
        [200, 1],
        [100, 1],
      ])
    })
  })

  describe('flat-line', () => {
    const spec = requireDrawingType('flat-line').anchorSpec()
    const anchors = (): PersistedDrawingAnchor[] => [
      point('baseStart', 100, 10),
      point('baseEnd', 200, 20),
      point('flatStart', 150, 30),
      point('flatEnd', 250, 40),
    ]

    it('普通写入把水平边对齐到斜边端点与同一价格线', () => {
      const next = syncSharedAnchors(spec, anchors())
      expect(next.map((anchor) => [anchor.time, anchor.price])).toEqual([
        [100, 10],
        [200, 20],
        [100, 30],
        [200, 30],
      ])
    })

    it('拖水平边末端同时改斜边末端时间与水平边起点价格', () => {
      const next = syncSharedAnchors(spec, anchors(), 3)
      expect(next.map((anchor) => [anchor.time, anchor.price])).toEqual([
        [100, 10],
        [250, 20],
        [100, 40],
        [250, 40],
      ])
    })
  })

  describe('disjoint-channel', () => {
    const spec = requireDrawingType('disjoint-channel').anchorSpec()
    const anchors = (): PersistedDrawingAnchor[] => [
      point('baseStart', 100, 10),
      point('baseEnd', 200, 20),
      point('oppositeEnd', 300, 30),
      point('oppositeStart', 400, 40),
    ]

    it('普通写入把对边端点时间锁定到基线端点', () => {
      const next = syncSharedAnchors(spec, anchors())
      expect(next.map((anchor) => anchor.time)).toEqual([100, 200, 200, 100])
    })

    it('拖基线起点时对边起点跟随时间', () => {
      const next = syncSharedAnchors(
        spec,
        [
          point('baseStart', 150, 10),
          point('baseEnd', 200, 20),
          point('oppositeEnd', 300, 30),
          point('oppositeStart', 400, 40),
        ],
        0,
      )
      expect(next[3]?.time).toBe(150)
      expect(next[2]?.time).toBe(200)
    })
  })

  describe('parallel-channel', () => {
    const spec = requireDrawingType('parallel-channel').anchorSpec()
    const anchors = (): PersistedDrawingAnchor[] => [
      point('baseStart', 100, 10),
      point('baseEnd', 200, 20),
      point('oppositeStart', 300, 30),
      point('oppositeEnd', 400, 40),
    ]

    it('普通写入把对边端点时间锁定到基线端点', () => {
      const next = syncSharedAnchors(spec, anchors())
      expect(next.map((anchor) => anchor.time)).toEqual([100, 200, 100, 200])
    })

    it('拖对边起点时反向同步基线起点时间', () => {
      const next = syncSharedAnchors(spec, anchors(), 2)
      expect(next[0]?.time).toBe(300)
      expect(next[1]?.time).toBe(200)
    })
  })

  it('共享目标不存在时直接报错', () => {
    const spec = requireDrawingType('position').anchorSpec()
    const broken = {
      ...spec,
      slots: [{ ...spec.slots[1]!, sharedWith: { time: 'missing' } }],
    }
    expect(() => syncSharedAnchors(broken, [point('entry', 500, 100)])).toThrow(/unknown slot/)
  })

  it('每个 sharedWith 都指向注册形状里存在的槽位', () => {
    for (const kind of DRAWING_KIND_VALUES) {
      const spec = requireDrawingType(kind).anchorSpec()
      const roles = new Set(spec.slots.map((slot) => slot.role))
      for (const slot of spec.slots) {
        for (const role of Object.values(slot.sharedWith ?? {})) {
          if (role === undefined) continue
          expect(roles.has(role), `${kind}.${slot.role}`).toBe(true)
        }
      }
    }
  })
})
