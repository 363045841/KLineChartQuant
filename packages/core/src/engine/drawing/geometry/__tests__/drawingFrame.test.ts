/**
 * 绘图帧快照：渲染与命中共享同一份锚点解析、投影构造与时间/文字规则。
 */
import { describe, expect, it } from 'vitest'
import {
  createKLineData,
  createMockRenderContext,
} from '@/engine/__tests__/helpers/renderTestKit'
import { createTimeFormatter } from '@/foundation/time/index.js'
import { createDrawingObject } from '../../__tests__/helpers/drawingTestKit'
import {
  createDrawingProjection,
  createDrawingSeriesSnapshot,
  renderContextDrawingFrame,
  resolvedAnchorTime,
} from '../impl/drawingFrame'

describe('DrawingFrame', () => {
  const formatter = createTimeFormatter('Asia/Shanghai')
  const context = createMockRenderContext({
    data: createKLineData(4),
    period: '5',
    displayTimeFormatter: formatter,
  })
  const seriesData = createDrawingSeriesSnapshot(context.data)

  it('解析索引锚点与时间锚点的数字时间和当前帧索引', () => {
    const frame = renderContextDrawingFrame(context, seriesData)
    const drawing = createDrawingObject({
      id: 'line',
      kind: 'trend-line',
      anchors: [
        { id: 'a', type: 'point', logicalIndex: 1, price: 10 },
        { id: 'b', type: 'point', time: String(createKLineData(4)[3]!.timestamp), price: 20 },
      ],
    })
    const resolved = frame.resolveDrawing(drawing)
    expect(resolved.anchors.map((anchor) => anchor.index)).toEqual([1, 3])
    expect(resolved.anchors.map((anchor) => resolvedAnchorTime(anchor))).toEqual([
      context.coordinates.logicalToTime(1),
      createKLineData(4)[3]!.timestamp,
    ])
  })

  it('投影与轴标签共用同一 formatter、周期粒度与文字度量', () => {
    const frame = renderContextDrawingFrame(context, seriesData)
    const drawing = createDrawingObject({
      id: 'line',
      kind: 'trend-line',
      anchors: [
        { id: 'a', type: 'point', logicalIndex: 0, price: 10 },
        { id: 'b', type: 'point', logicalIndex: 3, price: 20 },
      ],
    })
    const axis = frame.axisFor(drawing)
    const projection = createDrawingProjection(frame, axis, { selected: true })
    const timestamp = createKLineData(4)[2]!.timestamp
    expect(projection.formatTime(timestamp)).toBe(frame.formatTime(timestamp))
    expect(projection.formatTime(timestamp)).toBe(formatter.formatDateTime(timestamp))
    expect(projection.measureText('abc', 12)).toBe(frame.measureText('abc', 12))
    expect(projection.isLogAxis).toBe(axis.isLogAxis)
    expect(projection.selected).toBe(true)
  })
})
