/** 横向标尺策略契约：各数据视图只通过自身策略派生横向几何与能力。 */
import { describe, expect, it } from 'vitest'
import type { TimeShareRange } from '@/data/provider/types'
import {
  createTimeShareDay,
  createTimeSharePoints,
  createTimeShareRange,
} from '@/engine/__tests__/helpers/timeShareTestKit'
import { KLINE_GAP_RATIOS } from '@/foundation/config/chartSettings'
import { MAX_GAP_SLOTS, VISIBLE_GAP_SLOTS } from '@/foundation/geometry/barSlots'
import { ChartDataViewId } from '@/foundation/types/chartView'
import type { ChartSeriesDatum } from '@/foundation/types/price'
import { ASHARE_MARKET_SESSION } from '@/foundation/utils/timeShareAxisLabels'
import { LATEST_RIGHT_MARGIN_BARS, SCALE_X_STRATEGIES } from '../scaleXStrategies'
import type { ScaleXInput } from '../types'

/** 分时点统一落在 A 股上午 session 内，保证 slot 索引与数组下标一致。 */
const TIME_SHARE_OPEN = Date.UTC(2026, 0, 5, 1, 30)

function timeSharePoints(length: number): ChartSeriesDatum[] {
  return createTimeSharePoints(length, (index) => ({
    timestamp: TIME_SHARE_OPEN + index * 60_000,
    price: 10 + index * 0.01,
    average: 10,
  }))
}

function bars(length: number): ChartSeriesDatum[] {
  return Array.from({ length }, (_, i) => ({
    timestamp: 20260101 + i,
    open: 10,
    high: 11,
    low: 9,
    close: 10,
  }))
}

/** 五日快照：两个交易日，每日一个 session 点。 */
function fiveDayRange(): TimeShareRange {
  return createTimeShareRange({
    days: [
      createTimeShareDay({
        tradingDate: '2026-01-05',
        preClose: 10,
        data: [{ timestamp: TIME_SHARE_OPEN, price: 10, average: 10 }],
      }),
      createTimeShareDay({
        tradingDate: '2026-01-06',
        preClose: 10,
        data: [{ timestamp: TIME_SHARE_OPEN + 86_400_000, price: 10.2, average: 10.1 }],
      }),
    ],
  })
}

function input(overrides: Partial<ScaleXInput> & Pick<ScaleXInput, 'view'>): ScaleXInput {
  return {
    width: 600,
    dpr: 1,
    kWidth: 8,
    kGapRatio: KLINE_GAP_RATIOS.standard,
    maxGapSlots: MAX_GAP_SLOTS,
    sessionSlotWidth: null,
    data: bars(20),
    dataLength: 20,
    marketSession: null,
    timeShareRange: null,
    scroll: 0,
    ...overrides,
  }
}

describe('SCALE_X_STRATEGIES', () => {
  it.each([400, 800, 1600])('blank buffers follow the current plot width %s', (width) => {
    const strategy = SCALE_X_STRATEGIES[ChartDataViewId.KLine]
    const projected = strategy.project(input({ view: ChartDataViewId.KLine, width }))
    expect(projected.domOffset).toBe(width)
    expect(projected.contentWidth - projected.seriesWidth).toBe(width * 2)
    expect(projected.scrollBounds.min).toBeGreaterThanOrEqual(-width)
  })
  it('K 线保持模型滚动并由中心网格派生索引', () => {
    const snapshot = SCALE_X_STRATEGIES[ChartDataViewId.KLine].project(
      input({ view: ChartDataViewId.KLine, scroll: 0 }),
    )
    expect(snapshot.scroll).toBe(0)
    expect(snapshot.range.end).toBeGreaterThan(0)
    expect(snapshot.viewportWidth).toBe(600)
    const negative = snapshot.indexAtWorld(-5000)!
    expect(negative).toBeLessThan(0)
    // 负索引落在最近槽位中心（kWidth=8、gap=4.8 → step=12.8，ORIGIN 对齐物理像素），故存在半个槽位误差。
    expect(Math.abs(snapshot.worldAtIndex(negative)! + 5000)).toBeLessThanOrEqual(
      snapshot.grid.step / 2,
    )
  })

  it('密度系数只改变槽距，不改变实体宽度', () => {
    const strategy = SCALE_X_STRATEGIES[ChartDataViewId.KLine]
    const compact = strategy.project(
      input({ view: ChartDataViewId.KLine, kGapRatio: KLINE_GAP_RATIOS.compact }),
    )
    const loose = strategy.project(
      input({ view: ChartDataViewId.KLine, kGapRatio: KLINE_GAP_RATIOS.loose }),
    )
    expect(compact.kWidthPx).toBe(loose.kWidthPx)
    expect(compact.kGap).toBeCloseTo(8 * KLINE_GAP_RATIOS.compact, 10)
    expect(loose.kGap).toBeCloseTo(8 * KLINE_GAP_RATIOS.loose, 10)
  })

  it('槽距保持连续，取整余量只落在实体间距上', () => {
    const snapshot = SCALE_X_STRATEGIES[ChartDataViewId.KLine].project(
      input({ view: ChartDataViewId.KLine, kWidth: 8 }),
    )
    // 小数槽距是平滑缩放的前提；实体宽度与间距不另做像素取整派生。
    expect(snapshot.grid.step).toBeCloseTo(8 + 8 * KLINE_GAP_RATIOS.standard, 10)
    const nominalGap = snapshot.grid.step - snapshot.kWidthPx
    for (let index = 1; index < 5; index++) {
      const gap = snapshot.positions[index]! - snapshot.positions[index - 1]! - snapshot.kWidthPx
      expect(Math.abs(gap - nominalGap)).toBeLessThanOrEqual(1)
    }
  })

  it('实体退化为 1 物理像素时间距归零，但槽距仍随宽度增长', () => {
    const strategy = SCALE_X_STRATEGIES[ChartDataViewId.KLine]
    const line = strategy.project(
      input({ view: ChartDataViewId.KLine, kWidth: 1, kGapRatio: KLINE_GAP_RATIOS.standard }),
    )
    const slightlyWider = strategy.project(
      input({ view: ChartDataViewId.KLine, kWidth: 1.2, kGapRatio: KLINE_GAP_RATIOS.standard }),
    )
    expect(line.kGap).toBe(0)
    expect(line.grid.step).toBeCloseTo(1, 10)
    expect(slightlyWider.kGap).toBe(0)
    expect(slightlyWider.grid.step).toBeCloseTo(1.2, 10)
  })

  it('普通分时忽略传入滚动与遗留槽宽，固定适配视口', () => {
    const strategy = SCALE_X_STRATEGIES[ChartDataViewId.TimeShare]
    const snapshot = strategy.project(
      input({
        view: ChartDataViewId.TimeShare,
        data: timeSharePoints(10),
        dataLength: 10,
        marketSession: ASHARE_MARKET_SESSION,
        sessionSlotWidth: 50,
        scroll: 9999,
      }),
    )
    expect(snapshot.scroll).toBe(0)
    expect(snapshot.contentWidth).toBe(600)
    expect(snapshot.capabilities.allowPan).toBe(false)
    // 视口宽 600 时每个交易槽约 2.5px，数据点落在其实际 session 槽位中心。
    expect(snapshot.centers[0]).toBe(61)
    expect(strategy.navigate(snapshot, 500)).toBe(0)
  })

  it('普通分时在时间戳落在交易时段外时保持索引对齐并断段', () => {
    const points = timeSharePoints(3)
    points[1] = { ...points[1]!, timestamp: Date.UTC(2026, 0, 5, 4, 0) }

    const snapshot = SCALE_X_STRATEGIES[ChartDataViewId.TimeShare].project(
      input({
        view: ChartDataViewId.TimeShare,
        data: points,
        dataLength: 3,
        marketSession: ASHARE_MARKET_SESSION,
      }),
    )

    expect(snapshot.centers).toHaveLength(3)
    expect(snapshot.timeShareGeometry?.segments).toEqual([
      expect.objectContaining({ dataStartIndex: 0, dataEndIndex: 1 }),
      expect.objectContaining({ dataStartIndex: 2, dataEndIndex: 3 }),
    ])
  })

  it('五日分时按交易日与交易槽位派生内容宽度并限制导航', () => {
    const snapshot = SCALE_X_STRATEGIES[ChartDataViewId.FiveDayTimeShare].project(
      input({
        view: ChartDataViewId.FiveDayTimeShare,
        data: timeSharePoints(2),
        dataLength: 2,
        marketSession: ASHARE_MARKET_SESSION,
        timeShareRange: fiveDayRange(),
      }),
    )
    // 2 个交易日 × 240 槽全部分布在视口内：每槽恰好占 1px，其余物理余量留给右侧未来空间。
    expect(snapshot.range.end).toBe(2)
    expect(snapshot.capabilities.allowPan).toBe(true)
    expect(snapshot.grid.step).toBeCloseTo(1, 10)
    expect(snapshot.contentWidth).toBe(600)
    expect(snapshot.indexAtWorld(snapshot.centers[0]!)).toBe(0)
  })

  it('只注册 K 线、分时与五日分时三种图表视图', () => {
    expect(Object.keys(SCALE_X_STRATEGIES).sort()).toEqual([
      'fiveDayTimeShare',
      'kline',
      'timeshare',
    ])
  })
})

describe('缺口留白', () => {
  /** 交易日偏移（以天为单位）；第 4 根与第 5 根之间空一天。 */
  const GAPPED_DAYS = [0, 1, 2, 3, 4, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20]
  const HOUR_MS = 3_600_000

  /** 含一个休市缺口的小时序列；日线及以上不留白，因此用日内周期验证。 */
  function gappedBars(): ChartSeriesDatum[] {
    return GAPPED_DAYS.map((hour) => ({
      timestamp: hour * HOUR_MS,
      open: 10,
      high: 11,
      low: 9,
      close: 10,
    }))
  }

  function gappedSnapshot(maxGapSlots = MAX_GAP_SLOTS) {
    return SCALE_X_STRATEGIES[ChartDataViewId.KLine].project(
      input({
        view: ChartDataViewId.KLine,
        data: gappedBars(),
        dataLength: GAPPED_DAYS.length,
        maxGapSlots,
      }),
    )
  }

  it('隐藏空档：缺口不占额外槽位，后续 bar 一槽一根', () => {
    const snapshot = gappedSnapshot()
    expect(snapshot.slots.slotOfIndex(4)).toBe(4)
    expect(snapshot.slots.slotOfIndex(5)).toBe(5)
    expect(snapshot.slots.lastSlot).toBe(GAPPED_DAYS.length - 1)
    const acrossGap = snapshot.centers[5]! - snapshot.centers[4]!
    const normal = snapshot.centers[4]! - snapshot.centers[3]!
    expect(Math.abs(acrossGap - snapshot.grid.step)).toBeLessThanOrEqual(1)
    expect(Math.abs(normal - snapshot.grid.step)).toBeLessThanOrEqual(1)
  })

  it('显示空档：缺口占两槽，后续 bar 顺延一槽', () => {
    const snapshot = gappedSnapshot(VISIBLE_GAP_SLOTS)
    expect(snapshot.slots.maxGapSlots).toBe(VISIBLE_GAP_SLOTS)
    expect(snapshot.slots.slotOfIndex(4)).toBe(4)
    expect(snapshot.slots.slotOfIndex(5)).toBe(6)
    expect(snapshot.slots.lastSlot).toBe(GAPPED_DAYS.length)
    // 缺口两侧中心相差两槽，缺口中间留出一根空白槽位。
    const acrossGap = snapshot.centers[5]! - snapshot.centers[4]!
    expect(Math.abs(acrossGap - 2 * snapshot.grid.step)).toBeLessThanOrEqual(1)
  })

  it('显示空档：缺口空白槽位的指针吸附到两侧真实 bar', () => {
    const snapshot = gappedSnapshot(VISIBLE_GAP_SLOTS)
    const step = snapshot.grid.step
    const blank = snapshot.grid.origin + 5 * step
    // 指针先吸附到最近的整数槽位：空白槽位左侧归 4、右侧归 6。
    expect(snapshot.indexAtWorld(blank - step * 0.6)).toBe(4)
    expect(snapshot.indexAtWorld(blank + step * 0.6)).toBe(5)
    // 吸附后的索引必须落在真实 bar 的中心上，而不是空白槽位。
    for (const world of [blank - step * 0.6, blank + step * 0.6]) {
      const snapped = snapshot.indexAtWorld(world)!
      expect(snapshot.slots.slotOfIndex(snapped)).not.toBe(5)
      expect(snapshot.worldAtIndex(snapped)).toBeCloseTo(
        snapshot.centers[snapped - snapshot.range.start]!,
        6,
      )
    }
  })

  it('内容宽度按槽位累计，缺口计入滚动范围', () => {
    const snapshot = gappedSnapshot()
    expect(snapshot.seriesWidth).toBeCloseTo((snapshot.slots.lastSlot + 1) * snapshot.grid.step, 6)
  })

  it('缺口区的指针吸附到两侧真实 bar', () => {
    const snapshot = gappedSnapshot()
    const gapWorld = snapshot.grid.origin + 5 * snapshot.grid.step
    expect(snapshot.indexAtWorld(gapWorld)).toBe(5)
    expect(snapshot.indexAtWorld(gapWorld - snapshot.grid.step * 0.6)).toBe(4)
    // 吸附后的索引必须落在真实 bar 的中心上，而不是空白槽位。
    const snapped = snapshot.indexAtWorld(gapWorld)!
    expect(snapshot.worldAtIndex(snapped)).toBeCloseTo(
      snapshot.centers[snapped - snapshot.range.start]!,
      6,
    )
  })

  it('可见区间仍以数据索引表达，覆盖缺口两侧的 bar', () => {
    const snapshot = gappedSnapshot()
    expect(snapshot.range.start).toBe(0)
    expect(snapshot.range.end).toBeGreaterThanOrEqual(GAPPED_DAYS.length)
    expect(snapshot.centers).toHaveLength(snapshot.range.end - snapshot.range.start)
  })
})

describe('最新端定位', () => {
  it('K 线停在最新一根完整可见并保留固定未来槽位', () => {
    const strategy = SCALE_X_STRATEGIES[ChartDataViewId.KLine]
    const snapshot = strategy.project(
      input({ view: ChartDataViewId.KLine, width: 600, data: bars(200), dataLength: 200 }),
    )
    const latest = strategy.latest(snapshot)!

    const lastBarEnd = snapshot.seriesWidth + snapshot.kGap
    expect(latest + snapshot.viewportWidth - lastBarEnd).toBeCloseTo(
      LATEST_RIGHT_MARGIN_BARS * snapshot.grid.step,
      6,
    )
  })

  it('数据不足一屏时最新端停在左边界', () => {
    const strategy = SCALE_X_STRATEGIES[ChartDataViewId.KLine]
    const snapshot = strategy.project(
      input({ view: ChartDataViewId.KLine, width: 600, data: bars(3), dataLength: 3 }),
    )
    expect(strategy.latest(snapshot)).toBe(0)
  })

  it('普通分时没有最新端，五日分时停在内容最右端', () => {
    const single = SCALE_X_STRATEGIES[ChartDataViewId.TimeShare]
    const singleSnapshot = single.project(
      input({
        view: ChartDataViewId.TimeShare,
        data: timeSharePoints(10),
        dataLength: 10,
        marketSession: ASHARE_MARKET_SESSION,
      }),
    )
    expect(single.latest(singleSnapshot)).toBeNull()

    const fiveDay = SCALE_X_STRATEGIES[ChartDataViewId.FiveDayTimeShare]
    const fiveDaySnapshot = fiveDay.project(
      input({
        view: ChartDataViewId.FiveDayTimeShare,
        data: timeSharePoints(2),
        dataLength: 2,
        marketSession: ASHARE_MARKET_SESSION,
        timeShareRange: fiveDayRange(),
      }),
    )
    expect(fiveDay.latest(fiveDaySnapshot)).toBe(
      Math.max(0, fiveDaySnapshot.contentWidth - fiveDaySnapshot.viewportWidth),
    )
  })
})
