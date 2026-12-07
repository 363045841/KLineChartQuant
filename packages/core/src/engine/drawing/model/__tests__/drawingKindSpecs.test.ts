/** 种类声明表的不变量：名称唯一、锚点数自洽、Agent 枚举与通道集合由声明派生。 */
import { describe, expect, it } from 'vitest'
import { requireDrawingType } from '../../shape/registry'
import {
  AGENT_DRAWING_KINDS,
  DRAWING_KIND_VALUES,
  drawingKindName,
  drawingKindSettings,
} from '../impl/drawingKindSpecs'
import { getDrawingInputAnchorCount, materializeDrawingAnchors } from '../impl/materializeAnchors'

describe('drawing kind specs', () => {
  it('每个种类都有唯一的非空显示名', () => {
    const names = DRAWING_KIND_VALUES.map((kind) => drawingKindName(kind))
    expect(names.every((name) => name.trim().length > 0)).toBe(true)
    expect(new Set(names).size).toBe(names.length)
  })

  it('持久锚点数覆盖输入锚点数，并可由物化补齐达到', () => {
    for (const kind of DRAWING_KIND_VALUES) {
      const input = getDrawingInputAnchorCount(kind)
      const persisted = requireDrawingType(kind).anchorSpec().slots.length
      expect(persisted).toBeGreaterThanOrEqual(input)
      const anchors = Array.from({ length: input }, (_, index) => ({
        id: `anchor-${index}`,
        time: index + 1,
        price: 100 + index,
      }))
      expect(materializeDrawingAnchors(kind, anchors, () => 'generated')).toHaveLength(persisted)
    }
  })

  it('Agent 开放全部可放置种类', () => {
    // 用户与 Agent 等权：工具栏能放置的图元，drawing_create 同样能创建。
    expect(AGENT_DRAWING_KINDS).toEqual([...DRAWING_KIND_VALUES])
  })

  it('填充能力由样式字段唯一声明', () => {
    const supportsFill = (kind: (typeof DRAWING_KIND_VALUES)[number]): boolean =>
      requireDrawingType(kind).styleSpec().fields.some((field) => field.path === 'fill')
    for (const kind of ['rectangle', 'triangle', 'arc', 'curve', 'parallel-channel'] as const) {
      expect(supportsFill(kind)).toBe(true)
    }
    for (const kind of ['trend-line', 'label', 'fib-retracement', 'gann-box'] as const) {
      expect(supportsFill(kind)).toBe(false)
    }
  })

  it('参数声明由形状 codec 派生，并统一使用 params 路径', () => {
    const paramsOf = (kind: Parameters<typeof drawingKindSettings>[0]) =>
      drawingKindSettings(kind).fields.filter((field) => field.path.startsWith('params.'))
    expect(paramsOf('gann-box')).toEqual([
      expect.objectContaining({
        path: 'params.levels',
        kind: 'levelList',
        level: { labelEditable: true, layout: 'rows' },
      }),
    ])
    expect(paramsOf('fib-retracement').map((field) => field.path)).toEqual([
      'params.levels',
      'params.showRatios',
      'params.showPrices',
      'params.background',
      'params.logScale',
      'params.reverse',
      'params.labelSide',
    ])
    const fibFields = drawingKindSettings('fib-retracement').fields
    expect(fibFields.map((field) => field.path)).not.toContain('style.stroke')
    expect(fibFields.map((field) => field.path)).not.toContain('style.textColor')
    expect(fibFields.find((field) => field.path === 'extend')).toMatchObject({
      tab: '参数',
      group: '线段',
    })
    expect(paramsOf('trend-line')).toEqual([])
    expect(paramsOf('parallel-channel')).toEqual([])
    expect(paramsOf('date-price-range').map((field) => [field.path, field.kind])).toEqual([
      ['params.showPrice', 'boolean'],
      ['params.showDate', 'boolean'],
    ])
    expect(paramsOf('position').map((field) => field.path)).toEqual([
      'params.accountBalance',
      'params.riskPercent',
      'params.showText',
      'params.showHeader',
      'params.showLossSize',
      'params.showTargetLabel',
      'params.showStopLabel',
      'params.showPrices',
      'params.profitColor',
      'params.lossColor',
    ])
    expect(drawingKindSettings('position').fields.some((field) => field.path === 'anchors')).toBe(true)
  })
})
