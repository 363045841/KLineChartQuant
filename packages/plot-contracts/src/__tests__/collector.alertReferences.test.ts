/** 警报参考线绑定按绘图列保存，不随逐 bar 输出复制。 */
import { describe, expect, it } from 'vitest'
import { PlotCollector } from '../collector.js'

describe('PlotCollector alert references', () => {
  it('keeps one binding per plot and uses the latest declaration', () => {
    const collector = new PlotCollector({ barCount: 1 })
    collector.onAlertBinding('target', { input: 'price', basePrice: 0, pricePerUnit: 1 })
    collector.onAlertBinding('target', { input: 'percent', basePrice: 100, pricePerUnit: 2 })

    expect(collector.collectAlertReferences()).toEqual([
      { plot: 'target', input: 'percent', basePrice: 100, pricePerUnit: 2 },
    ])
  })

  it('clears on a full run and keeps bindings across incremental runs', () => {
    const collector = new PlotCollector({ barCount: 2 })
    collector.onAlertBinding('target', { input: 'price', basePrice: 0, pricePerUnit: 1 })
    collector.prepare(2, 1)
    expect(collector.collectAlertReferences()).toHaveLength(1)

    collector.prepare(2, 0)
    expect(collector.collectAlertReferences()).toEqual([])
  })
})
