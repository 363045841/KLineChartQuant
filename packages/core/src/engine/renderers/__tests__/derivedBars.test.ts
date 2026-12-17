/**
 * 派生降噪 K 线（Heikin-Ashi / Renko / 新价线）与市场轮廓（VRVP / SVP / TPO）契约单测。
 */
import { describe, expect, it } from 'vitest'
import { computeMarketProfileSnapshot } from '@/components/volumeProfile/index'
import {
  computeHeikinAshiBars,
  computeLineBreakBars,
  computeRenkoBars,
} from '@/engine/renderers/derivedBars'
import type { KLineData } from '@/foundation/types/price'

const SAMPLE_BARS: ReadonlyArray<KLineData> = Array.from({ length: 40 }, (_, i) => {
  const base = 100 + Math.sin(i / 4) * 8 + i * 0.4
  return {
    timestamp: Date.UTC(2026, 0, i + 1),
    open: base - 1,
    high: base + 2.5,
    low: base - 2.2,
    close: base + (i % 3 === 0 ? -0.6 : 1.2),
    volume: 1000 + (i % 7) * 400,
  }
})

describe('derivedBars & marketProfile', () => {
  it('按标准公式计算平均 K 线（Heikin-Ashi）并严格保持 1:1 时间轴长度', () => {
    const ha = computeHeikinAshiBars(SAMPLE_BARS)
    expect(ha).toHaveLength(SAMPLE_BARS.length)
    const b0 = SAMPLE_BARS[0]!
    expect(ha[0]!.close).toBeCloseTo((b0.open + b0.high + b0.low + b0.close) / 4, 8)
    expect(ha[0]!.open).toBeCloseTo((b0.open + b0.close) / 2, 8)
    const b1 = SAMPLE_BARS[1]!
    expect(ha[1]!.open).toBeCloseTo((ha[0]!.open + ha[0]!.close) / 2, 8)
    expect(ha[1]!.high).toBeCloseTo(Math.max(b1.high, ha[1]!.open, ha[1]!.close), 8)
    expect(ha[1]!.low).toBeCloseTo(Math.min(b1.low, ha[1]!.open, ha[1]!.close), 8)
  })

  it('支持固定点值与 ATR 动态盒高的砖形图（Renko），未达阈值时维持砖体平台', () => {
    const adaptive = computeRenkoBars(SAMPLE_BARS)
    expect(adaptive).toHaveLength(SAMPLE_BARS.length)
    for (const brick of adaptive) {
      expect(brick.high).toBeGreaterThanOrEqual(brick.low)
      expect(Math.abs(brick.close - brick.open)).toBeGreaterThan(0)
    }

    const fixed = computeRenkoBars(SAMPLE_BARS, { boxSize: 2 })
    expect(fixed).toHaveLength(SAMPLE_BARS.length)
    for (const brick of fixed) {
      expect(Math.abs(brick.close - brick.open)).toBeCloseTo(2, 8)
    }
  })

  it('按三线突破包络计算新价线（Line Break）并过滤小幅回调噪音', () => {
    const lineBreak = computeLineBreakBars(SAMPLE_BARS, 3)
    expect(lineBreak).toHaveLength(SAMPLE_BARS.length)
    for (let i = 0; i < lineBreak.length; i++) {
      expect(lineBreak[i]!.timestamp).toBe(SAMPLE_BARS[i]!.timestamp)
      expect(lineBreak[i]!.high).toBeGreaterThanOrEqual(lineBreak[i]!.low)
    }
  })

  it('计算 VRVP / SVP / TPO 快照并准确输出 70% 价值区（POC / VAH / VAL）与时段字母矩阵', () => {
    const vrvp = computeMarketProfileSnapshot(SAMPLE_BARS, { mode: 'vrvp', rowCount: 24 })
    expect(vrvp).not.toBeNull()
    expect(vrvp!.rows).toHaveLength(24)
    expect(vrvp!.vah).toBeGreaterThanOrEqual(vrvp!.poc)
    expect(vrvp!.poc).toBeGreaterThanOrEqual(vrvp!.val)
    expect(vrvp!.valueAreaPercent).toBeGreaterThanOrEqual(0.68)

    const svp = computeMarketProfileSnapshot(SAMPLE_BARS, { mode: 'svp', rowCount: 20 })
    expect(svp).not.toBeNull()
    expect(svp!.barCount).toBe(30)

    const tpo = computeMarketProfileSnapshot(SAMPLE_BARS, { mode: 'tpo', rowCount: 16 })
    expect(tpo).not.toBeNull()
    expect(tpo!.rows.some((row) => row.tpoLetters.includes('A'))).toBe(true)
  })
})
