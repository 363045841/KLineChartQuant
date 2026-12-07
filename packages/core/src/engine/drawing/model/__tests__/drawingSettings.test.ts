/** 图元设置契约：schema 声明、路径读取、原子 patch 与多选混合值。 */
import { describe, expect, it } from 'vitest'

import { createDrawingObject } from '../../__tests__/helpers/drawingTestKit.js'
import { drawingKindSettings } from '../impl/drawingKindSpecs.js'
import {
  applyDrawingSettings,
  persistableDrawingSettings,
  projectFinerTimeframeSetting,
  readDrawingSettings,
} from '../impl/drawingSettings.js'

describe('drawing settings schema', () => {
  it('参数与根字段都进入同一份 schema，不再有隐藏字段', () => {
    const channel = drawingKindSettings('parallel-channel').fields
    const line = drawingKindSettings('trend-line').fields
    expect(channel).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ path: 'extend', kind: 'select' }),
        expect.objectContaining({ path: 'style.fill', kind: 'color' }),
      ]),
    )
    expect(line).toEqual(
      expect.arrayContaining([expect.objectContaining({ path: 'extend', kind: 'select' })]),
    )
  })
})

describe('applyDrawingSettings', () => {
  it('替换档位后清理最后一个失效标签', () => {
    const drawing = createDrawingObject({
      id: 'fib', kind: 'fib-retracement', labels: { 'level:4': { text: 'old', position: 'end' } },
    })
    const next = applyDrawingSettings(drawing, { 'params.levels': [{ ratio: 1, color: '#ff0000', enabled: true }] })
    expect(next.labels).toEqual({})
  })

  it('共同声明为参数设置提供默认值、编辑范围与写入校验', () => {
    const drawing = createDrawingObject({ id: 'position', kind: 'position' })
    const risk = drawingKindSettings('position').fields.find((field) => field.path === 'params.riskPercent')!
    expect(risk).toMatchObject({ min: 0, max: 100, step: 0.1 })
    expect(applyDrawingSettings(drawing, {}).params.riskPercent).toBe(1)
    expect(applyDrawingSettings(drawing, { [risk.path]: risk.max }).params.riskPercent).toBe(100)
    expect(() => applyDrawingSettings(drawing, { [risk.path]: risk.max! + 1 })).toThrow()
  })

  it('一次 patch 同时写样式、参数与根字段', () => {
    const drawing = createDrawingObject({
      id: 'range',
      kind: 'date-price-range',
      params: { showPrice: true, showDate: true },
    })
    const next = applyDrawingSettings(drawing, {
      'style.strokeWidth': 4,
      'params.showPrice': false,
      visible: false,
    })
    expect(next.style.strokeWidth).toBe(4)
    expect(next.params.showPrice).toBe(false)
    expect(next.visible).toBe(false)
    expect(drawing.params.showPrice).toBe(true)
  })

  it('标签与参数在同一 patch 中先落参数再校验标签目标', () => {
    const drawing = createDrawingObject({
      id: 'fib',
      kind: 'fib-retracement',
      params: {
        levels: [
          { ratio: 0.5, color: '#26a69a', enabled: true },
          { ratio: 0.618, color: '#ef5350', enabled: true },
        ],
      },
    })
    const next = applyDrawingSettings(drawing, {
      'params.levels': [
        { ratio: 0.25, color: '#26a69a', enabled: true },
        { ratio: 0.5, color: '#ef5350', enabled: true },
      ],
      labels: { 'level:1': { text: 'middle', position: 'start' } },
    })
    expect(next.labels?.['level:1']?.text).toBe('middle')
  })

  it('非法路径直接报错，不静默丢弃', () => {
    const drawing = createDrawingObject({ id: 'line', kind: 'trend-line' })
    expect(() => applyDrawingSettings(drawing, { unknown: 1 })).toThrow()
    expect(() =>
      applyDrawingSettings(drawing, { labels: { 'level:0.5': { text: 'x', position: 'start' } } }),
    ).toThrow()
  })
})

describe('readDrawingSettings', () => {
  it('多选只保留共有字段，并把不一致的当前值标为混合', () => {
    const first = createDrawingObject({
      id: 'a',
      kind: 'trend-line',
      style: { stroke: '#111111' },
    })
    const second = createDrawingObject({
      id: 'b',
      kind: 'trend-line',
      style: { stroke: '#222222' },
    })
    const reading = readDrawingSettings([first, second])
    expect(reading.mixed.has('style.stroke')).toBe(true)
    expect(reading.schema.fields.some((field) => field.path === 'labels')).toBe(false)
  })

  it('模板快照只包含 persistable 字段', () => {
    const drawing = createDrawingObject({
      id: 'line',
      kind: 'trend-line',
      style: { stroke: '#123456', strokeWidth: 2 },
      labels: { line: { text: 'note', position: 'end' } },
    })
    const settings = persistableDrawingSettings(readDrawingSettings([drawing]))
    expect(settings).toMatchObject({ 'style.stroke': '#123456', 'style.strokeWidth': 2 })
    expect(settings).not.toHaveProperty('labels')
    expect(settings).not.toHaveProperty('anchors')
    expect(settings).not.toHaveProperty('visible')
  })
})

describe('projectFinerTimeframeSetting', () => {
  const magnifier = createDrawingObject({
    id: 'magnifier',
    kind: 'magnifier',
    params: { timeframe: 'auto', upColor: '#26a69a', downColor: '#ef5350' },
  })
  const reading = readDrawingSettings([magnifier])
  const fieldOf = (projected: ReturnType<typeof projectFinerTimeframeSetting>) =>
    projected.schema.fields.find((field) => field.path === 'params.timeframe')

  it('选项只来自数据源声明的更细档位，自动始终保留', () => {
    const projected = projectFinerTimeframeSetting(reading, ['1', '5', '60', 'D'], 'D')
    expect(fieldOf(projected)?.options?.map((option) => option.value)).toEqual([
      'auto',
      '1',
      '5',
      '60',
    ])
  })

  it('没有可用档位时移除周期字段', () => {
    const projected = projectFinerTimeframeSetting(reading, ['D'], 'D')
    expect(fieldOf(projected)).toBeUndefined()
  })
})
