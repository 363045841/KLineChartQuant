/** 价格行为来源快照在文档层：创建捕获、非锚点更新保留、锚点变化重捕获与持久化。 */

import { applyDrawingPatch, createDrawingObject } from '@363045841yyt/klinechart-plot-contracts'
import { describe, expect, it } from 'vitest'
import type { DrawingObject } from '@/engine/drawing/types'
import { createDrawingDocumentFixture } from '../../__tests__/helpers/drawingDocumentFixture'

const DAY = 86_400_000
const START = Date.UTC(2026, 0, 5)

const daily = (timestamp: number, open: number, high: number, low: number, close: number) => ({
  timestamp,
  open,
  high,
  low,
  close,
})

function sourceSeries() {
  return [
    daily(START, 95, 100, 90, 98),
    daily(START + DAY, 105, 108, 102, 106), // FVG 中间 K 线；也是订单块/流动性信号 K 线
    daily(START + 2 * DAY, 112, 118, 110, 116),
    daily(START + 3 * DAY, 115, 116, 109, 114),
    daily(START + 4 * DAY, 120, 135, 90, 100), // 订单块/流动性信号 K 线
    daily(START + 5 * DAY, 101, 104, 98, 103),
  ]
}

describe('价格行为来源快照文档行为', () => {
  it('创建三种价格行为图元时按当前周期与序列捕获来源快照', () => {
    const { document } = createDrawingDocumentFixture(() => 'asset-a', {
      period: 'D',
      series: sourceSeries(),
    })
    const common = { paneId: 'main', style: { stroke: '#2962ff' } }
    const fvg = document.createDrawing({
      ...common,
      kind: 'fair-value-gap',
      anchors: [{ timestamp: START + DAY, price: 100 }],
    })
    expect(fvg.priceActionOrigin).toEqual({
      kind: 'fair-value-gap',
      period: 'D',
      startTime: START,
      activeFrom: START + 3 * DAY,
      bull: true,
      top: 110,
      bottom: 100,
    })
    const block = document.createDrawing({
      ...common,
      kind: 'order-block',
      anchors: [{ timestamp: START + 4 * DAY, price: 100 }],
      params: { range: 'body' },
    })
    expect(block.priceActionOrigin).toEqual({
      kind: 'order-block',
      period: 'D',
      startTime: START + 4 * DAY,
      activeFrom: START + 5 * DAY,
      open: 120,
      high: 135,
      low: 90,
      close: 100,
    })
    const liquidity = document.createDrawing({
      ...common,
      kind: 'liquidity',
      anchors: [{ timestamp: START + 4 * DAY, price: 100 }],
      params: { side: 'high' },
    })
    expect(liquidity.priceActionOrigin).toEqual({
      kind: 'liquidity',
      period: 'D',
      startTime: START + 4 * DAY,
      activeFrom: START + 5 * DAY,
      open: 120,
      high: 135,
      low: 90,
      close: 100,
    })
  })

  it('捕获不到来源快照时保持无快照，不崩溃并继续旧回退', () => {
    const flat = sourceSeries().map((item, index) => ({
      ...item,
      high: 105,
      low: 100,
      open: 102,
      close: 103,
      timestamp: START + index * DAY,
    }))
    const { document } = createDrawingDocumentFixture(() => 'asset-a', {
      period: 'D',
      series: flat,
    })
    const drawing = document.createDrawing({
      kind: 'fair-value-gap',
      paneId: 'main',
      anchors: [{ timestamp: START + DAY, price: 100 }],
      style: { stroke: '#2962ff' },
    })
    expect(drawing.priceActionOrigin).toBeUndefined()
    const { document: emptyDocument } = createDrawingDocumentFixture(() => 'asset-a')
    const block = emptyDocument.createDrawing({
      kind: 'order-block',
      paneId: 'main',
      anchors: [{ timestamp: START, price: 100 }],
      style: { stroke: '#2962ff' },
    })
    expect(block.priceActionOrigin).toBeUndefined()
  })

  it('只改样式、可见性或参数时保留原来源快照，全量更新缺省快照也不会丢', () => {
    const { document } = createDrawingDocumentFixture(() => 'asset-a', {
      period: 'D',
      series: sourceSeries(),
    })
    const drawing = document.createDrawing({
      kind: 'order-block',
      paneId: 'main',
      anchors: [{ timestamp: START + 4 * DAY, price: 100 }],
      params: { range: 'body' },
      style: { stroke: '#2962ff' },
    })
    const origin = drawing.priceActionOrigin
    expect(origin).toBeDefined()
    const styled = document.updateDrawingFromInput(drawing.id, {
      style: { stroke: '#ef5350' },
      visible: false,
    })
    expect(styled?.priceActionOrigin).toEqual(origin)
    const ranged = document.applySettings([drawing.id], { 'params.range': 'wick' })
    expect(ranged[0]?.params.range).toBe('wick')
    expect(ranged[0]?.priceActionOrigin).toEqual(origin)
    const current = document.getDrawing(drawing.id)!
    const { priceActionOrigin: _omitted, ...withoutOrigin } = current
    const fullUpdated = document.updateDrawing({
      ...withoutOrigin,
      style: { ...current.style, strokeWidth: 3 },
    })
    expect(fullUpdated?.style.strokeWidth).toBe(3)
    expect(fullUpdated?.priceActionOrigin).toEqual(origin)
  })

  it('updateDrawingFromInput、拖拽与复制在锚点变化后按当前周期重新捕获', () => {
    const { document } = createDrawingDocumentFixture(() => 'asset-a', {
      period: 'D',
      series: sourceSeries(),
    })
    const drawing = document.createDrawing({
      kind: 'order-block',
      paneId: 'main',
      anchors: [{ timestamp: START + 4 * DAY, price: 100 }],
      style: { stroke: '#2962ff' },
    })
    const moved = document.updateDrawingFromInput(drawing.id, {
      anchors: [{ timestamp: START + DAY, price: 100 }],
    })
    expect(moved?.priceActionOrigin).toMatchObject({
      kind: 'order-block',
      startTime: START + DAY,
      activeFrom: START + 2 * DAY,
      open: 105,
      high: 108,
      low: 102,
      close: 106,
    })

    const current = document.getDrawing(drawing.id)!
    const anchorId = current.anchors[0]!.id
    const dragged = document.commitDrawingDrag(drawing.id, [
      { id: anchorId, type: 'point', time: START + 4 * DAY, price: 100 },
    ])
    expect(dragged?.priceActionOrigin).toMatchObject({
      startTime: START + 4 * DAY,
      activeFrom: START + 5 * DAY,
      open: 120,
      high: 135,
      low: 90,
      close: 100,
    })

    const source = document.getDrawing(drawing.id)!
    const [copy] = document.duplicateDrawings([
      {
        source,
        anchors: [{ id: 'new-anchor', type: 'point', time: START + 3 * DAY, price: 100 }],
      },
    ])
    expect(copy?.priceActionOrigin).toMatchObject({
      startTime: START + 3 * DAY,
      activeFrom: START + 4 * DAY,
      open: 115,
      high: 116,
      low: 109,
      close: 114,
    })
    expect(copy?.priceActionOrigin).not.toBe(source.priceActionOrigin)
    expect(source.priceActionOrigin).toMatchObject({ startTime: START + 4 * DAY })
  })

  it('FVG 重定位到无缺口位置时清掉旧快照并回退旧行为', () => {
    const series = [
      ...sourceSeries(),
      ...Array.from({ length: 7 }, (_, index) =>
        daily(START + (6 + index) * DAY, 102, 105, 100, 103),
      ),
    ]
    const { document } = createDrawingDocumentFixture(() => 'asset-a', {
      period: 'D',
      series,
    })
    const drawing = document.createDrawing({
      kind: 'fair-value-gap',
      paneId: 'main',
      anchors: [{ timestamp: START + DAY, price: 100 }],
      style: { stroke: '#2962ff' },
    })
    expect(drawing.priceActionOrigin).toBeDefined()
    // 指数 9 距离原有缺口超过三根搜索范围，且仍在已加载序列内，捕获失败。
    const moved = document.updateDrawingFromInput(drawing.id, {
      anchors: [{ timestamp: START + 9 * DAY, price: 100 }],
    })
    expect(moved?.priceActionOrigin).toBeUndefined()
  })

  it('来源快照可 JSON 序列化，导入归一化与克隆深拷贝不丢字段', () => {
    const { document } = createDrawingDocumentFixture(() => 'asset-a', {
      period: 'D',
      series: sourceSeries(),
    })
    const drawing = document.createDrawing({
      kind: 'fair-value-gap',
      paneId: 'main',
      anchors: [{ timestamp: START + DAY, price: 100 }],
      style: { stroke: '#2962ff' },
    })
    const origin = drawing.priceActionOrigin
    expect(origin).toBeDefined()
    const cloned = createDrawingObject({ ...drawing, id: 'copy' })
    expect(cloned.priceActionOrigin).toEqual(origin)
    expect(cloned.priceActionOrigin).not.toBe(origin)
    expect(applyDrawingPatch(cloned, { visible: false }).priceActionOrigin).toEqual(origin)

    const serialized: DrawingObject[] = JSON.parse(JSON.stringify(document.listDrawings()))
    document.replaceDrawings(serialized)
    expect(document.getDrawing(drawing.id)?.priceActionOrigin).toEqual(origin)
  })
})
