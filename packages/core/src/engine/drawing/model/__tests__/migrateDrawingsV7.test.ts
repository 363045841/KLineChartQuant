/** 第 7 版迁移：补齐完整样式，并把 Fib 档位标签从比例改成索引。 */

import {
  DEFAULT_DRAWING_FONT_SIZE,
  DEFAULT_DRAWING_STROKE_WIDTH,
} from '@/foundation/tokens/index.js'
import { describe, expect, it } from 'vitest'
import type { DrawingObject } from '../../types.js'
import { normalizeImportedDrawing } from '../impl/drawingNormalization.js'
import { migrateDrawingsV7 } from '../impl/migrateDrawingsV7.js'

/** 旧版回撤：档位带 label，带比例键标签，没有方向、显示参数与完整样式。 */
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
    'level:9': { text: 'missing', position: 'end' },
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

describe('migrateDrawingsV7', () => {
  it('补齐完整样式，把比例标签改成索引，并补上旧方向与显示默认值', () => {
    const migrated = migrateDrawingsV7({ drawings: [legacyFib] })
    const drawing = migrated.drawings?.[0]
    expect(drawing?.style).toMatchObject({
      stroke: '#2962ff',
      strokeWidth: DEFAULT_DRAWING_STROKE_WIDTH,
      strokeStyle: 'solid',
      fontSize: DEFAULT_DRAWING_FONT_SIZE,
    })
    expect(drawing?.style.textColor).toBeUndefined()
    expect(drawing?.labels).toEqual({
      'level:1': { text: 'mid', position: 'center' },
      'level:2': { text: 'deep', position: 'start' },
    })
    expect(drawing?.params).toMatchObject({
      showRatios: true,
      showPrices: true,
      background: true,
      labelSide: 'left',
      reverse: true,
    })
    const levels = drawing?.params.levels as ReadonlyArray<Record<string, unknown>>
    expect(levels.map((level) => 'label' in level)).toEqual([false, false, false])
  })

  it('非 Fib 图元只补齐样式，参数与标签保持原样', () => {
    const line: DrawingObject = {
      ...legacyFib,
      id: 'line',
      kind: 'trend-line',
      params: {},
      labels: {},
      style: { stroke: '#123456' },
    }
    const migrated = migrateDrawingsV7({ drawings: [line] }).drawings?.[0]
    expect(migrated?.params).toEqual({})
    expect(migrated?.labels).toEqual({})
    expect(migrated?.style).toMatchObject({
      stroke: '#123456',
      strokeWidth: DEFAULT_DRAWING_STROKE_WIDTH,
      fontSize: DEFAULT_DRAWING_FONT_SIZE,
    })
  })

  it('没有图元时不产生新对象', () => {
    const document = { drawings: [] }
    expect(migrateDrawingsV7(document)).toBe(document)
  })

  it('迁移器迁移旧标签与样式，当前形状不会被二次改名', () => {
    const imported = normalizeImportedDrawing(
      migrateDrawingsV7({ drawings: [legacyFib] }).drawings?.[0] ?? legacyFib,
    )
    expect(imported.labels).toEqual({
      'level:1': { text: 'mid', position: 'center' },
      'level:2': { text: 'deep', position: 'start' },
    })
    expect(imported.style.stroke).toBe('#2962ff')
    expect(imported.style.strokeWidth).toBe(DEFAULT_DRAWING_STROKE_WIDTH)
    expect(imported.style.fontSize).toBe(DEFAULT_DRAWING_FONT_SIZE)

    const current: DrawingObject = {
      ...legacyFib,
      labels: { 'level:1': { text: 'mid', position: 'center' } },
      params: {
        ...legacyFib.params,
        showRatios: true,
        showPrices: true,
        background: true,
        labelSide: 'left',
        reverse: true,
      },
    }
    const currentMigrated = normalizeImportedDrawing(
      migrateDrawingsV7({ drawings: [current] }).drawings?.[0] ?? current,
    )
    expect(currentMigrated.labels).toEqual({
      'level:1': { text: 'mid', position: 'center' },
    })
  })

  it('样式已有显式值时只补缺失字段', () => {
    const drawing: DrawingObject = {
      ...legacyFib,
      params: {
        ...legacyFib.params,
        showRatios: true,
        showPrices: true,
        background: true,
        labelSide: 'left',
        reverse: false,
      },
      style: { stroke: '#abcdef', strokeWidth: 4, fontSize: 20 },
    }
    const migrated = migrateDrawingsV7({ drawings: [drawing] }).drawings?.[0]
    expect(migrated?.style).toMatchObject({
      stroke: '#abcdef',
      strokeWidth: 4,
      strokeStyle: 'solid',
      fontSize: 20,
    })
  })
})
