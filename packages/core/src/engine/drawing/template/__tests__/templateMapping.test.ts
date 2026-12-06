/**
 * 模板字段映射用例：模板就是 schema 的 persistable 设置快照。
 */

import { describe, expect, it } from 'vitest'

import { createDrawingObject } from '../../__tests__/helpers/drawingTestKit.js'
import { drawingKindSettings } from '../../model/impl/drawingKindSpecs.js'
import { captureDrawingTemplate, templateSettingsFor } from '../impl/templateMapping.js'

describe('templateMapping', () => {
  it('抓取 schema 标记为可持久化的设置，不保存文字、点位与可见性', () => {
    const drawing = createDrawingObject({
      id: 'range',
      kind: 'date-price-range',
      params: { showPrice: false, showDate: true },
      labels: { line: { text: '区间', position: 'end' } },
      style: { stroke: '#123456', strokeWidth: 2 },
    })
    const template = captureDrawingTemplate('命名', drawing)
    expect(template?.name).toBe('命名')
    expect(template?.settings).toMatchObject({
      'style.stroke': '#123456',
      'style.strokeWidth': 2,
      'params.showPrice': false,
      'params.showDate': true,
    })
    expect(template?.settings).not.toHaveProperty('labels')
    expect(template?.settings).not.toHaveProperty('anchors')
    expect(template?.settings).not.toHaveProperty('visible')
  })

  it('应用模板时只保留当前 schema 可持久化的字段', () => {
    const schema = drawingKindSettings('date-price-range')
    const patch = templateSettingsFor(
      {
        name: 't',
        settings: {
          'style.stroke': '#111111',
          'params.showPrice': false,
          labels: { line: { text: '不应进入', position: 'start' } },
          unknown: 1,
        },
      },
      schema,
    )
    expect(patch).toEqual({
      'style.stroke': '#111111',
      'params.showPrice': false,
    })
  })
})
