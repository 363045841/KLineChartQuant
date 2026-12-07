/**
 * IndexedDB 模板仓库用例：CRUD、脏数据过滤、写失败传播与释放。
 */

import 'fake-indexeddb/auto'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { createDrawingTemplateStore } from '../impl/indexedDbTemplateStore.js'
import { applyDrawingSettings, drawingSettingsSchemaFor } from '../../model/impl/drawingSettings.js'
import { createDrawingObject } from '../../__tests__/helpers/drawingTestKit.js'
import { templateSettingsFor } from '../impl/templateMapping.js'

const DATABASE_NAME = '@363045841yyt/klinechart-drawing-templates'

let store: ReturnType<typeof createDrawingTemplateStore>

/** 删除测试数据库，确保用例之间没有持久化状态。 */
function deleteDatabase(): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase(DATABASE_NAME)
    request.onsuccess = () => resolve()
    request.onerror = () => reject(request.error)
    request.onblocked = () => reject(new Error('Database deletion blocked'))
  })
}

beforeEach(async () => {
  await deleteDatabase()
  store = createDrawingTemplateStore()
})

afterEach(async () => {
  await store.dispose()
})

describe('createDrawingTemplateStore', () => {
  it('升级 V1 模板并用同一次设置写入恢复样式与已有标签位置', async () => {
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.open(DATABASE_NAME, 1)
      request.onupgradeneeded = () => request.result.createObjectStore('templates').put([
        { name: '旧模板', style: { stroke: '#abcdef', strokeWidth: 3 }, labelPosition: 'end' },
        { name: '当前模板', settings: { 'style.stroke': '#123456' } },
      ], 'trend-line')
      request.onerror = () => reject(request.error)
      request.onsuccess = () => {
        request.result.close()
        resolve()
      }
    })
    const templates = await store.list('trend-line')
    expect(templates).toHaveLength(2)
    const drawing = createDrawingObject({ id: 'line', kind: 'trend-line', labels: { line: { text: '保留', position: 'start', side: 'below' } } })
    const patch = templateSettingsFor(templates[0]!, drawingSettingsSchemaFor([drawing]))
    const applied = applyDrawingSettings(drawing, patch)
    expect(applied.style).toMatchObject({ stroke: '#abcdef', strokeWidth: 3 })
    expect(applied.labels?.line).toEqual({ text: '保留', position: 'end', side: 'below' })
    expect(templates[1]?.settings).toEqual({ 'style.stroke': '#123456' })
  })

  it('按图元类型完成新增、同名替换与删除，且不影响其他类型', async () => {
    const rectangle = {
      name: '红框',
      settings: { 'style.fill': '#ff0000', 'style.stroke': '#000000' },
    }
    const dashed = {
      name: '虚线',
      settings: {
        'style.stroke': '#abcdef',
        'style.strokeWidth': 3,
        'style.strokeStyle': 'dashed',
      },
    }
    await store.upsert('rectangle', rectangle)
    expect(await store.upsert('rectangle', dashed)).toEqual([rectangle, dashed])
    expect(await store.list('trend-line')).toEqual([])

    const original = { name: '样式', settings: { 'style.stroke': '#123456' } }
    const other = { name: '其它', settings: { 'style.stroke': '#abcdef' } }
    await store.upsert('trend-line', original)
    await store.upsert('trend-line', other)
    const replacement = {
      name: '样式',
      settings: { 'style.stroke': '#fedcba', 'style.strokeWidth': 2 },
    }
    expect(await store.upsert('trend-line', replacement)).toEqual([replacement, other])
    expect(await store.remove('trend-line', '不存在')).toEqual([replacement, other])
    expect(await store.remove('trend-line', '其它')).toEqual([replacement])
    expect(await store.list('trend-line')).toEqual([replacement])
  })

  it('读取时丢弃非法持久化数据', async () => {
    await store.upsert('trend-line', { name: '有效', settings: { 'style.stroke': '#123456' } })
    // 名称为空视为脏数据，读取时被过滤。
    await store.upsert('trend-line', { name: '', settings: { 'style.stroke': '#123456' } })
    expect((await store.list('trend-line')).map((item) => item.name)).toEqual(['有效'])
  })

  it('IndexedDB 不可用时写操作抛出类型化错误', async () => {
    vi.stubGlobal('indexedDB', undefined)
    try {
      await expect(
        store.upsert('trend-line', { name: 'x', settings: {} }),
      ).rejects.toMatchObject({
        code: 'PERSISTENCE_UNAVAILABLE',
      })
    } finally {
      vi.unstubAllGlobals()
    }
  })
})
