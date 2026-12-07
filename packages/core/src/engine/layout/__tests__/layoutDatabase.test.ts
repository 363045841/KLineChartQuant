/** 布局库第 5 步迁移：只升级第 6 版文档，第 5 版留给读取边界。 */

import {
  DEFAULT_DRAWING_FONT_SIZE,
  DEFAULT_DRAWING_STROKE_WIDTH,
} from '@/foundation/tokens/index.js'
import { describe, expect, it } from 'vitest'
import type { DrawingObject } from '../../drawing/types.js'
import { migrateLayoutDocument } from '../impl/migrateLayoutDocument.js'
import {
  migrateLayoutArchiveRecord,
  migrateLayoutArchiveRecordV7,
} from '../impl/layoutDatabase.js'

const fib: DrawingObject = {
  id: 'fib',
  kind: 'fib-retracement',
  paneId: 'main',
  visible: true,
  anchors: [
    { id: 'a', type: 'point', time: 1_000, price: 100 },
    { id: 'b', type: 'point', time: 2_000, price: 200 },
  ],
  labels: { 'level:0.5': { text: 'mid', position: 'center' } },
  params: {
    levels: [
      { ratio: 0, color: '#111111', enabled: true, label: '0' },
      { ratio: 0.5, color: '#222222', enabled: true, label: '0.5' },
    ],
  },
  style: { stroke: '#2962ff' },
}

/** 构造带版本号的最小具名文档。 */
function document(version: number, drawings: readonly DrawingObject[] = []) {
  return {
    version,
    id: 'default',
    name: 'Fib',
    workspaces: {},
    panePriceAxisModes: {},
    drawings,
  }
}

describe('migrateLayoutArchiveRecord', () => {
  it('直接导入和数据库升级执行相同的版本变换，并保持 V8 文档原样', () => {
    const v6 = document(6, [fib])
    const archive = { activeId: 'default', autoSave: true, documents: { default: v6 } }
    const upgraded = migrateLayoutArchiveRecord(archive) as typeof archive
    const imported = migrateLayoutDocument(v6)
    expect(imported).toEqual(upgraded.documents.default)
    expect(migrateLayoutDocument(imported)).toBe(imported)
  })

  it('V5 的数字索引标签先转成命名标签，再执行文本与 Fib 迁移', () => {
    const label = { text: '文字', position: 'center' }
    const input = document(5, [
      { ...fib, labels: { line: { 1: label } } as unknown as DrawingObject['labels'] },
      { ...fib, kind: 'label', labels: { area: { 0: label } } as unknown as DrawingObject['labels'] },
    ])
    expect(migrateLayoutDocument(input).drawings).toMatchObject([
      { labels: { 'level:1': label } },
      { labels: {}, text: { value: '文字' } },
    ])
  })

  it('未显式设置透明度的旧填充保留描边色及历史透明度', () => {
    const old = { ...fib, kind: 'rectangle' as const, style: { stroke: '#ff0000' } }
    const current = migrateLayoutDocument(document(6, [old])).drawings[0]!
    expect(current.style.fill).toBe('#ff00001a')
    expect(current.style).not.toHaveProperty('fillOpacity')
  })

  it('把第 6 版文档升级到第 7 版并迁移 Fib 标签', () => {
    const migrated = migrateLayoutArchiveRecordV7({
      activeId: 'default',
      autoSave: true,
      documents: { default: document(6, [fib]) },
    }) as { documents: Record<string, { version: number; drawings: DrawingObject[] }> }
    const migratedFib = migrated.documents.default!.drawings[0]!
    expect(migrated.documents.default!.version).toBe(7)
    expect(migratedFib.labels).toEqual({ 'level:1': { text: 'mid', position: 'center' } })
    expect(migratedFib.params).toMatchObject({ reverse: true, showRatios: true })
    expect(migratedFib.style).toMatchObject({
      strokeWidth: DEFAULT_DRAWING_STROKE_WIDTH,
      fontSize: DEFAULT_DRAWING_FONT_SIZE,
    })
  })

  it('把第 7 版文档升级到第 8 版并合并透明度与箭头字段', () => {
    const legacy: DrawingObject = {
      ...fib,
      style: Object.assign({ stroke: '#2962ff' }, {
        fill: '#2962ff',
        fillOpacity: 0.1,
        strokeStyle: 'arrow_both',
      }) as DrawingObject['style'],
    }
    const migrated = migrateLayoutArchiveRecord({
      activeId: 'default',
      autoSave: true,
      documents: { default: document(7, [legacy]) },
    }) as { documents: Record<string, { version: number; drawings: DrawingObject[] }> }
    expect(migrated.documents.default!.version).toBe(8)
    const style = migrated.documents.default!.drawings[0]!.style as Record<string, unknown>
    expect(style.fillOpacity).toBeUndefined()
    expect(String(style.fill)).toMatch(/^#2962ff[0-9a-f]{2}$/)
    expect(style.arrow).toBe('both')
    expect(style.strokeStyle).toBe('solid')
  })

  it('第 5 版文档保持原样，交给读取边界处理旧品种符号', () => {
    const record = {
      activeId: 'default',
      autoSave: true,
      documents: { default: document(5, [fib]) },
    }
    expect(migrateLayoutArchiveRecord(record)).toBe(record)
  })
})
