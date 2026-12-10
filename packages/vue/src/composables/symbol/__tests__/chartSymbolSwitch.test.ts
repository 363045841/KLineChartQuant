/** 主品种切换：周期/复权能力收敛、目录登记与异步切换生命周期透传。 */

import { createSignal, type SymbolSpec } from '@363045841yyt/klinechart-core'
import type { ChartDataView, SymbolInfo } from '@363045841yyt/klinechart-core/controllers'
import {
  type InstrumentDescriptor,
  InstrumentType,
  KLineAdjustment,
  KLinePeriod,
} from '@363045841yyt/klinechart-core/market-data'
import { describe, expect, it } from 'vitest'
import { type ChartSymbolSwitchTarget, switchChartSymbol } from '../chartSymbolSwitch.js'

const targetInstrument: InstrumentDescriptor = {
  id: 'binance:spot:BTCUSDT',
  source: 'binance',
  symbol: 'BTCUSDT',
  name: 'BTC / USDT',
  instrumentType: InstrumentType.Crypto,
  exchange: 'BINANCE',
  marketModelId: 'BINANCE_SPOT',
  currency: 'USDT',
  capabilities: {
    bars: {
      periods: [KLinePeriod.Min5, KLinePeriod.Daily],
      adjustments: [KLineAdjustment.None],
    },
  },
}

describe('switchChartSymbol', () => {
  it('收敛不受支持的周期与复权并透传 setPrimaryMarket 的完成信号', async () => {
    let resolveTransition: (() => void) | undefined
    const registered: ReadonlyArray<SymbolInfo>[] = []
    const committed: (SymbolSpec | null)[] = []
    const symbols = createSignal<ReadonlyArray<SymbolSpec>>([])
    const chartMode = createSignal<ChartDataView>('kline')
    const controller: ChartSymbolSwitchTarget = {
      symbols,
      chartMode,
      registerSymbols(infos: ReadonlyArray<SymbolInfo>) {
        registered.push(infos)
      },
      setPrimaryMarket(spec: SymbolSpec | null) {
        committed.push(spec)
        return new Promise<void>((resolve) => {
          resolveTransition = resolve
        })
      },
    }

    let settled = false
    const pending = switchChartSymbol(controller, targetInstrument, {
      period: KLinePeriod.Weekly,
      adjust: KLineAdjustment.Qfq,
    }).then(() => {
      settled = true
    })

    expect(registered).toHaveLength(1)
    expect(committed).toEqual([
      {
        instrument: targetInstrument,
        period: KLinePeriod.Min5,
        adjust: KLineAdjustment.None,
      },
    ])
    expect(settled).toBe(false)

    resolveTransition?.()
    await pending
    expect(settled).toBe(true)
  })
})
