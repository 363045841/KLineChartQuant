/** 内置价格警报的条件、目标价与时段必须在两种执行后端一致。 */
import { describe, expect, it } from 'vitest'
import { BACKENDS } from '../../__tests__/backends.js'
import { barsFromCloses, shippedSource } from '../../__tests__/marketData.js'
import type { ScriptParamValue } from '../../quickjs/types.js'
import type { ScriptRequestContext } from '../../request/types.js'

const context: ScriptRequestContext = {
  symbol: 'TEST',
  snapshots: [],
  time: { period: '1min', session: { timeZone: 'UTC', sessions: [{ open: 570, close: 960 }] } },
}
const monday = Date.parse('2026-09-21T00:00:00Z')

describe.each(BACKENDS)('$name 价格警报', ({ prepare }) => {
  it.each<{
    label: string
    inputs: Readonly<Record<string, ScriptParamValue>>
    closes: readonly number[]
    targets: readonly number[]
    event?: boolean
  }>([
    { label: '穿越', inputs: { priceCondition: '穿越' }, closes: [105, 99], targets: [100] },
    { label: '上穿含边界', inputs: { priceCondition: '上穿' }, closes: [99, 100], targets: [100] },
    { label: '下穿', inputs: { priceCondition: '下穿' }, closes: [101, 99], targets: [100] },
    { label: '大于不含边界', inputs: { priceCondition: '大于' }, closes: [99, 100], targets: [100], event: false },
    { label: '小于', inputs: { priceCondition: '小于' }, closes: [99, 99], targets: [100] },
    { label: '进入通道', inputs: { kind: 'channel', channelCondition: '进入通道' }, closes: [94, 95], targets: [105, 95] },
    { label: '离开通道', inputs: { kind: 'channel', channelCondition: '离开通道' }, closes: [105, 106], targets: [105, 95] },
    { label: '在通道内', inputs: { kind: 'channel', channelCondition: '在通道内' }, closes: [100], targets: [105, 95] },
    { label: '在通道外', inputs: { kind: 'channel', channelCondition: '在通道外' }, closes: [95], targets: [105, 95], event: false },
    { label: '累计上涨', inputs: { kind: 'change', bars: 3, percent: 1 }, closes: [100, 120, 80, 101], targets: [101] },
    { label: '累计下跌', inputs: { kind: 'change', changeCondition: '下跌', bars: 3 }, closes: [100, 70, 120, 99], targets: [99] },
    { label: '历史不足', inputs: { kind: 'change', bars: 3 }, closes: [100, 120], targets: [], event: false },
  ])('$label 的判断与参考价一致', ({ inputs, closes, targets, event = true }) => {
    const script = prepare(shippedSource('price-alert'))
    try {
      const bars = barsFromCloses(closes)
      const barTime = bars.at(-1)!.time
      const output = script.output(bars, inputs, undefined, { barTime, time: barTime, closed: false })
      expect(output.alerts).toHaveLength(event ? 1 : 0)
      expect(output.plots.filter((plot) => plot.kind === 'line').map((plot) => plot.data.at(-1)?.value)).toEqual(targets)
    } finally {
      script.dispose()
    }
  })

  it.each([
    { changeCondition: '上涨', baseline: 120, pricePerUnit: 1.2 },
    { changeCondition: '下跌', baseline: 120, pricePerUnit: -1.2 },
  ])('$changeCondition 参考线携带末根实际使用的基准价', ({ changeCondition, baseline, pricePerUnit }) => {
    const script = prepare(shippedSource('price-alert'))
    try {
      const output = script.output(barsFromCloses([100, baseline, 99]), { kind: 'change', changeCondition })
      const point = output.plots.find((plot) => plot.kind === 'line')?.data.at(-1)
      expect(point?.value).toBe(baseline + pricePerUnit)
      expect(output.alertReferences).toContainEqual({
        plot: 'target', input: 'percent', basePrice: baseline, pricePerUnit,
      })
    } finally {
      script.dispose()
    }
  })

  it.each([
    { activeSession: '始终', start: 480, eventTime: 500, closed: false, triggered: true },
    { activeSession: '仅在交易时段内', start: 570, eventTime: 560, closed: false, triggered: false },
    { activeSession: '仅在交易时段内', start: 959, eventTime: 961, closed: true, triggered: true },
    { activeSession: '自定义时段', start: 1_499, eventTime: 1_499, closed: false, triggered: true },
    { activeSession: '自定义时段', start: 1_500, eventTime: 1_500, closed: false, triggered: false },
  ])('$activeSession 使用事件时间 $eventTime 判定', ({ activeSession, start, eventTime, closed, triggered }) => {
    const script = prepare(shippedSource('price-alert'))
    try {
      const barTime = monday + start * 60_000
      const bars = barsFromCloses([101]).map((bar) => ({ ...bar, time: barTime }))
      const output = script.output(bars, {
        activeSession, priceCondition: '大于', customSession: '2300-0100:2',
      }, context, { barTime, time: monday + eventTime * 60_000, closed })
      expect(output.alerts).toHaveLength(triggered ? 1 : 0)
      expect(output.plots.find((plot) => plot.kind === 'line')?.data.at(-1)?.value).toBe(100)
    } finally {
      script.dispose()
    }
  })
})
