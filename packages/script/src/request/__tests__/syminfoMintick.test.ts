/** syminfo.mintick：宿主传入的品种精度要一路传到脚本运行时。 */
import type { Bar, ScriptTimeContext } from '@363045841yyt/klinechart-plot-contracts'

import { beforeAll, describe, expect, it } from 'vitest'

import { BACKENDS } from '../../__tests__/backends.js'
import { requireValues } from '../../__tests__/marketData.js'
import { preloadQuickJS } from '../../__tests__/helpers/quickJSScript.js'

const context: ScriptTimeContext = {
  period: 'D',
  session: {
    timeZone: 'UTC',
    sessions: [{ open: 0, close: 1440 }],
    tradingDays: [0, 1, 2, 3, 4, 5, 6],
  },
}
const day = Date.UTC(2026, 0, 5)

/** 一根简单 K 线；用例只关心 mintick，不看行情。 */
function bar(time: number): Bar {
  return { time, open: 10, high: 12, low: 9, close: 11, volume: 1 }
}

beforeAll(preloadQuickJS)

describe.each(BACKENDS)('$name syminfo.mintick', ({ prepare }) => {
  it('读取宿主传入的最小报价单位', () => {
    const script = prepare(
      `defineIndicator({ version: 2, name:'Mintick', position:Position.main, onBar(){
      plot.Line(syminfo.mintick, 'mintick');
    }});`,
    )
    const output = script.run(
      [bar(day)],
      {},
      { symbol: 'TEST', time: context, tickSize: 0.01, snapshots: [] },
    )
    expect(requireValues(output, 'mintick')).toEqual([0.01])
  })

  it('宿主没提供精度时按 0 处理', () => {
    const script = prepare(
      `defineIndicator({ version: 2, name:'NoMintick', position:Position.main, onBar(){
      plot.Line(syminfo.mintick, 'mintick');
    }});`,
    )
    const output = script.run([bar(day)], {}, { symbol: 'TEST', time: context, snapshots: [] })
    expect(requireValues(output, 'mintick')).toEqual([0])
  })
})
