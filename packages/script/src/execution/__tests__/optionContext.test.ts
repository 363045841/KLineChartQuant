/** 期权快照注入：`option` 声明、宿主上下文与两种执行后端看到同一份数据。 */
import type {
  Bar,
  OptionIvHistoryRow,
  OptionMetricsRow,
} from '@363045841yyt/klinechart-plot-contracts'
import { beforeAll, describe, expect, it } from 'vitest'
import { BACKENDS } from '../../__tests__/backends.js'
import { requireValues } from '../../__tests__/marketData.js'
import { preloadQuickJS } from '../../__tests__/helpers/quickJSScript.js'
import type { ScriptOptionContext } from '../../request/types.js'

const DAY = Date.UTC(2026, 0, 5)
const BAR: Bar = { time: DAY, open: 100, high: 101, low: 99, close: 100, volume: 1 }

const METRICS: OptionMetricsRow = {
  underlying: 'BTC',
  capturedAt: DAY,
  expiry: '2026-12-25',
  dte: 10,
  atmIv: 60,
  underlyingPrice: 100,
  gammaFlip: 105,
  gammaFlipSource: 'front-expiry',
  callWall: null,
  putWall: null,
  callGammaWall: null,
  putGammaWall: null,
  maxPain: null,
  sigmaLower: null,
  sigmaUpper: null,
  sigma2Lower: null,
  sigma2Upper: null,
  allExpiriesGammaFlip: null,
  allExpiriesCallWall: null,
  allExpiriesPutWall: null,
  allExpiriesMaxPain: null,
  putCallRatio: null,
  allExpiriesPutCallRatio: null,
}

const IV_HISTORY: OptionIvHistoryRow = {
  underlying: 'BTC',
  day: '2026-01-04',
  atmIv: 55,
  frontIv: null,
  riskReversal25d: null,
  indexSpreadRatio: 0.01,
}

const OPTION: ScriptOptionContext = {
  underlying: 'BTC',
  status: 'ok',
  metrics: [METRICS],
  ivHistory: [IV_HISTORY],
}

const SOURCE = `defineIndicator({ version: 2, name: 'OptionProbe', position: Position.sub, option: true, onBar() {
  if (option === null) { plot.Line(1, 'has'); plot.Line(null, 'flip'); plot.Line(null, 'iv'); return }
  plot.Line(0, 'has');
  plot.Line(option.metrics[0].gammaFlip, 'flip');
  plot.Line(option.ivHistory[0].atmIv, 'iv');
} })`

beforeAll(preloadQuickJS)

describe.each(BACKENDS)('$name option 上下文', ({ prepare }) => {
  it('option: true 时读取宿主注入的快照', () => {
    const script = prepare(SOURCE)
    expect(script.definition.option).toBe(true)
    const output = script.run([BAR], {}, { symbol: 'TEST', option: OPTION, snapshots: [] })
    expect(requireValues(output, 'has')).toEqual([0])
    expect(requireValues(output, 'flip')).toEqual([105])
    expect(requireValues(output, 'iv')).toEqual([55])
  })

  it('没有期权能力时 option 为 null', () => {
    const output = prepare(SOURCE).run(
      [BAR],
      {},
      { symbol: 'TEST', option: null, snapshots: [] },
    )
    expect(requireValues(output, 'has')).toEqual([1])
  })
})
