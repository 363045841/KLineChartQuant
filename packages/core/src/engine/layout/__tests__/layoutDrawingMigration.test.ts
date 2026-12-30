/** 布局旧图元版本迁移：验证 v6/v7 到 v8 的样式、Fib 与字段收口规则。 */
import { describe, expect, it } from 'vitest'
import {
  DEFAULT_DRAWING_FONT_SIZE,
  DEFAULT_DRAWING_STROKE_WIDTH,
} from '@/foundation/tokens/index.js'
import type { DrawingObject } from '../../drawing/index.js'
import { migrateLegacyLayoutDrawings } from '../impl/layoutDrawingMigration.js'

/** v6 旧 Fib 图元：档位带 label、标签按比例存键，样式只有描边色。 */
const legacyFib: DrawingObject = {
  id: 'fib',
  kind: 'fib-retracement',
  paneId: 'main',
  visible: true,
  anchors: [
    { id: 'a', type: 'point', time: 1_000, price: 100 },
    { id: 'b', type: 'point', time: 2_000, price: 200 },
  ],
  labels: {
    'level:0.5': { text: 'mid', position: 'center' },
    'level:0.786': { text: 'deep', position: 'start' },
  },
  params: {
    levels: [
      { ratio: 0, color: '#111111', enabled: true, label: '0' },
      { ratio: 0.5, color: '#222222', enabled: true, label: '0.5' },
      { ratio: 0.786, color: '#333333', enabled: true, label: '0.786' },
    ],
  },
  style: { stroke: '#2962ff' },
}

/** 带旧 fillOpacity 与脚本箭头的矩形。 */
const legacyRectangle: DrawingObject & {
  style: DrawingObject['style'] & { fillOpacity: number }
} = {
  id: 'rect',
  kind: 'rectangle',
  paneId: 'main',
  visible: true,
  anchors: [
    { id: 'a', type: 'point', time: 1_000, price: 100 },
    { id: 'b', type: 'point', time: 2_000, price: 200 },
  ],
  params: {},
  style: {
    stroke: '#ff0000',
    fill: '#2962ff',
    fillOpacity: 0.1,
  },
}

/** v8 字段收口涉及的文本、多空开关、平行通道与开放轮廓样例。 */
const legacyLabel: DrawingObject = {
  ...legacyFib,
  id: 'label',
  kind: 'label',
  labels: { inside: { text: '标题', position: 'center' } },
  params: {},
}

const legacyPosition: DrawingObject = {
  ...legacyFib,
  id: 'position',
  kind: 'position',
  params: { showLabels: true },
}

const legacyChannel: DrawingObject = {
  ...legacyFib,
  id: 'channel',
  kind: 'parallel-channel',
  params: { extend: 'both' },
}

const legacyArc: DrawingObject = {
  ...legacyFib,
  id: 'arc',
  kind: 'arc',
  params: {},
}

describe('migrateLegacyLayoutDrawings', () => {
  it('v6 图元依次执行 v7 样式/Fib 迁移与 v8 字段收口', () => {
    const migrated = migrateLegacyLayoutDrawings(
      [legacyFib, legacyRectangle, legacyLabel, legacyPosition, legacyChannel, legacyArc],
      6,
    )
    const [fib, rectangle, label, position, channel, arc] = migrated

    expect(fib!.labels).toEqual({
      'level:1': { text: 'mid', position: 'center' },
      'level:2': { text: 'deep', position: 'start' },
    })
    expect(fib!.params).toMatchObject({ showRatios: true, reverse: true })
    expect(fib!.style).toMatchObject({
      stroke: '#2962ff',
      strokeWidth: DEFAULT_DRAWING_STROKE_WIDTH,
      fontSize: DEFAULT_DRAWING_FONT_SIZE,
    })

    expect(rectangle!.style.fill).toMatch(/^#2962ff[0-9a-f]{2}$/)
    expect(rectangle!.style).not.toHaveProperty('fillOpacity')

    expect(label!.labels).toEqual({})
    expect(label!.text).toMatchObject({ value: '标题', align: 'center', verticalAlign: 'middle' })
    expect(position!.params).toMatchObject({ showText: true })
    expect(channel!.extend).toBe('both')
    expect(channel!.params).not.toHaveProperty('extend')
    expect(arc!.style.fill).toBe('#2962ff00')
  })

  it('v7 图元只执行 v8 收口，v8 图元保持原样', () => {
    const v7Rectangle = {
      ...legacyRectangle,
      style: { ...legacyRectangle.style, strokeWidth: 2, fontSize: 12 },
    }
    const v7 = migrateLegacyLayoutDrawings([v7Rectangle], 7)
    expect(v7[0]!.style).not.toHaveProperty('fillOpacity')
    expect(v7[0]!.style.strokeWidth).toBe(2)

    const v8 = migrateLegacyLayoutDrawings([legacyFib], 8)
    expect(v8[0]).toBe(legacyFib)
  })
})
