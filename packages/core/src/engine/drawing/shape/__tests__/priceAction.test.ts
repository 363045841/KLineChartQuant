/** 价格行为纯函数：固定区间的生命周期评估与旧按锚点重算保持同一口径。 */
import { describe, expect, it } from 'vitest'
import {
  blockState,
  evaluateBlockEvents,
  evaluateGapEvents,
  evaluateLiquidityEvents,
  gapState,
  liquidityState,
  type PriceActionBar,
} from '../priceAction'

const bar = (open: number, high: number, low: number, close: number): PriceActionBar => ({
  open,
  high,
  low,
  close,
})

describe('价格行为生命周期纯函数', () => {
  it('FVG 按固定区间评估测试、50%、回补与反转，并忽略 fromIndex 之前的事件', () => {
    const range = { bull: true, top: 110, bottom: 100 }
    const bars = [
      bar(100, 101, 99, 100), // 形成完成后之前的深探，必须忽略
      bar(114, 115, 104, 108), // 测试 + 50%
      bar(108, 109, 99, 98), // 回补并以跌破底线收盘，确认反转
      bar(98, 99, 90, 95),
    ]
    expect(evaluateGapEvents(bars, range, 0)).toEqual({
      tested: 0,
      half: 0,
      filled: 0,
      inverted: 2,
    })
    const events = evaluateGapEvents(bars, range, 1)
    expect(events).toEqual({ tested: 1, half: 1, filled: 2, inverted: 2 })
    expect(
      evaluateGapEvents(
        [...bars, bar(98, 112, 97, 112)],
        { bull: false, top: 110, bottom: 100 },
        1,
      ),
    ).toEqual({ tested: 1, half: 1, filled: 1, inverted: 4 })
    expect(evaluateGapEvents(bars.slice(0, 1), range, 1)).toEqual({
      tested: null,
      half: null,
      filled: null,
      inverted: null,
    })
  })

  it('缺口状态与固定区间评估共享同一套索引与阈值', () => {
    const bars = [
      bar(95, 100, 90, 98),
      bar(105, 108, 102, 106),
      bar(112, 118, 110, 116),
      bar(114, 115, 109, 111),
      bar(111, 112, 104, 106),
      bar(106, 107, 99, 98),
    ]
    const state = gapState(bars, 1)
    expect(state).toMatchObject({ index: 1, bull: true, top: 110, bottom: 100, mid: 105 })
    expect(state).toMatchObject(evaluateGapEvents(bars, state!, 3))
  })

  it('订单块保留 leftAfterBreak 状态机：先离开、再测试/50%、破坏、再离开后回踩', () => {
    // bull=true 对应 close < open；区间 top=120 bottom=100 mid=110
    const range = { bull: true, top: 120, bottom: 100 }
    const bars = [
      bar(90, 130, 90, 80), // fromIndex 之前已破坏，必须忽略
      bar(135, 140, 125, 138), // 离开区间（low > top）
      bar(128, 132, 118, 125), // 测试上沿（low <= top），未到 50%
      bar(118, 122, 108, 112), // 触及 50%
      bar(112, 114, 95, 98), // 收盘跌破下沿，破坏
      bar(98, 99, 94, 96), // 破坏后离开（high < bottom）
      bar(96, 101, 95, 99), // 回踩下沿（high >= bottom）
    ]
    expect(evaluateBlockEvents(bars, range, 1)).toEqual({
      tested: 2,
      half: 3,
      broken: 4,
      retest: 6,
    })
    const state = blockState([bar(120, 130, 90, 100), ...bars.slice(1)], 0, 'body')
    expect(state).toMatchObject({
      index: 0,
      bull: true,
      top: 120,
      bottom: 100,
      tested: 2,
      half: 3,
      broken: 4,
      retest: 6,
    })
  })

  it('订单块实体/影线区间由同一根信号 K 线换算', () => {
    const signal = bar(120, 135, 90, 100)
    const state = blockState([signal, bar(105, 106, 101, 103)], 0, 'wick')
    expect(state).toMatchObject({ bull: true, top: 135, bottom: 90, mid: 112.5 })
  })

  it('流动性按固定价位评估扫单与突破，多空方向共用状态机', () => {
    const high = { high: true, price: 120 }
    const low = { high: false, price: 90 }
    const highBars = [
      bar(100, 125, 99, 118), // 影线扫单但收盘未越过
      bar(118, 121, 117, 121), // 收盘突破
      bar(121, 130, 120, 128),
    ]
    expect(evaluateLiquidityEvents(highBars, high, 0)).toEqual({ swept: 0, broken: 1 })
    expect(evaluateLiquidityEvents(highBars, high, 1)).toEqual({ swept: null, broken: 1 })
    const lowBars = [
      bar(95, 96, 85, 92), // 下影扫单
      bar(92, 93, 89, 89), // 收盘跌破
    ]
    expect(evaluateLiquidityEvents(lowBars, low, 0)).toEqual({ swept: 0, broken: 1 })
    const state = liquidityState([bar(100, 120, 90, 110), ...highBars], 0, 'high')
    expect(state).toMatchObject({ index: 0, high: true, price: 120, swept: 1, broken: 2 })
  })
})
