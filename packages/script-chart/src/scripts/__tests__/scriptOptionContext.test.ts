/** 脚本期权快照拼装：分钟覆盖整点、按时刻排序、状态取最坏与回填 IV 透传。 */
import type {
  OptionChainData,
  OptionDataStatus,
  OptionIvHistoryData,
  OptionIvHistoryRow,
  OptionMetricsData,
  OptionMetricsRow,
  OptionReader,
} from '@363045841yyt/klinechart-plot-contracts'
import { describe, expect, it } from 'vitest'
import { loadScriptOptionContext } from '../impl/prepareScriptMarketData.js'

const baseRow = {
  underlying: 'BTC',
  expiry: '2026-12-25',
  dte: 10,
  atmIv: 60,
  underlyingPrice: 100,
  gammaFlip: 105,
  gammaFlipSource: 'front-expiry' as const,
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

function metricsRow(capturedAt: number, gammaFlip: number): OptionMetricsRow {
  return { ...baseRow, capturedAt, gammaFlip }
}

function metricsData(
  rows: readonly OptionMetricsRow[],
  status: OptionDataStatus = 'ok',
): OptionMetricsData {
  return { underlying: 'BTC', resolution: 'minute', rows: [...rows], truncated: false, status }
}

const IV_ROW: OptionIvHistoryRow = {
  underlying: 'BTC',
  day: '2026-12-09',
  atmIv: 55,
  frontIv: null,
  riskReversal25d: null,
  indexSpreadRatio: 0.01,
}

function ivData(status: OptionDataStatus = 'ok'): OptionIvHistoryData {
  return { underlying: 'BTC', rows: [IV_ROW], truncated: false, status }
}

function readerOf(parts: {
  readonly minute: OptionMetricsData
  readonly hourly: OptionMetricsData
  readonly iv: OptionIvHistoryData
}): OptionReader {
  return {
    underlying: 'BTC',
    chain: async () =>
      ({
        underlying: 'BTC',
        capturedAt: 1,
        venue: 'deribit',
        underlyingPrice: 100,
        contracts: [],
        truncated: false,
        status: 'ok',
      }) satisfies OptionChainData,
    metrics: async (query) => (query?.resolution === 'hour' ? parts.hourly : parts.minute),
    ivHistory: async () => parts.iv,
  }
}

describe('loadScriptOptionContext', () => {
  it('分钟覆盖同刻整点并升序合并，回填 IV 原样带出', async () => {
    const context = await loadScriptOptionContext(
      readerOf({
        minute: metricsData([metricsRow(300, 106), metricsRow(200, 105)]),
        hourly: metricsData([metricsRow(100, 101), metricsRow(200, 102)]),
        iv: ivData(),
      }),
      undefined,
    )
    expect(context.status).toBe('ok')
    expect(context.metrics.map((row) => [row.capturedAt, row.gammaFlip])).toEqual([
      [100, 101],
      [200, 105],
      [300, 106],
    ])
    expect(context.ivHistory).toEqual([IV_ROW])
  })

  it.each([
    ['ok', 'ok', 'stale', 'stale'],
    ['stale', 'unavailable', 'ok', 'unavailable'],
  ] as const)(
    '状态取最坏：minute=%s hourly=%s iv=%s → %s',
    async (minute, hourly, iv, expected) => {
      const context = await loadScriptOptionContext(
        readerOf({
          minute: metricsData([], minute),
          hourly: metricsData([], hourly),
          iv: ivData(iv),
        }),
        undefined,
      )
      expect(context.status).toBe(expected)
    },
  )
})
