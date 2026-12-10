/**
 * 回归：SVP / PVP 在 1 日与 1 周主图上都能跑通并产出分布。
 *
 * 主图周期决定自动明细的档位：日线用 1 小时、周线用 4 小时，窗口都是脚本声明的 12 天。
 * 周线一根 K 线跨 7 天，明细窗口要在两根周线之间正确分桶，这里按真实档位喂明细验证
 * 对齐与分布渲染；库内的分箱、价值区算法另有专项用例。
 */
import { readFileSync } from 'node:fs'
import { createDefinitionRegistry } from '@363045841yyt/klinechart-core'
import type { Bar } from '@363045841yyt/klinechart-plot-contracts'
import { describe, expect, it, vi } from 'vitest'
import { NodeScriptWorker } from '../../../../script/src/worker/__tests__/nodeWorker.js'
import { createScriptService } from '../impl/createScriptService.js'
import { readDrawings } from './helpers/scriptResult.js'
import { testScriptPool } from './helpers/scriptTestPool.js'

const HOUR = 3_600_000
const DAY = 86_400_000
const WEEK = 7 * DAY
/** 周一，周线按自然周对齐。 */
const START = Date.UTC(2026, 0, 5)
/** 两个脚本声明的明细窗口下限：12 天。 */
const DETAIL_WINDOW = 12 * DAY
const BACKGROUND = '@token:volumeProfile.boxBackground'
/** 契约上限：单个指标的绘图对象数。 */
const DRAWING_LIMIT = 2000

/** 明细：涨跌交替，保证每行同时有上、下两份成交量。 */
function detailBar(time: number, index: number): Bar {
  const close = 100 + Math.floor(index / 24) * 0.5 + (index % 24) * 0.01
  const up = index % 2 === 0
  return {
    time,
    open: up ? close - 0.05 : close + 0.05,
    high: close + 0.2,
    low: close - 0.2,
    close,
    volume: 10,
  }
}

/** 判断是否为非空对象；绘图对象来自 Worker，结构先收窄再取值。 */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

/** 检查一条脚本在指定主图周期上的输出。 */
function summarize(result: unknown): { rectangles: number; backgrounds: number; lines: number } {
  let rectangles = 0
  let backgrounds = 0
  let lines = 0
  for (const item of readDrawings(result)) {
    if (!isRecord(item)) continue
    if (item.kind === 'trend-line') lines++
    if (item.kind !== 'rectangle') continue
    rectangles++
    if (isRecord(item.style) && item.style.fill === BACKGROUND) backgrounds++
  }
  return { rectangles, backgrounds, lines }
}

/** 一次用例：脚本、主图周期、主图根数与自动明细档位。 */
const CASES = [
  { name: 'svp', period: 'D', mainStep: DAY, mainCount: 30, detailStep: HOUR },
  { name: 'pvp', period: 'D', mainStep: DAY, mainCount: 30, detailStep: HOUR },
  { name: 'svp', period: 'W', mainStep: WEEK, mainCount: 20, detailStep: 4 * HOUR },
  { name: 'pvp', period: 'W', mainStep: WEEK, mainCount: 20, detailStep: 4 * HOUR },
] as const

async function compute(name: string, period: string, mainStep: number, mainCount: number, detailStep: number) {
  vi.stubGlobal('Worker', NodeScriptWorker)
  const source = readFileSync(new URL(`../../../../script/scripts/${name}.ts`, import.meta.url), 'utf8')
  const definitions = createDefinitionRegistry()
  const service = await createScriptService([], {
    definitions,
    persistence: { load: async () => null, save: async () => true },
    builtinSources: [source],
    createWorkerPool: testScriptPool,
  })
  const runtime = definitions.getDefinition(name.toUpperCase())?.runtime
  if (!runtime) throw new Error(`${name} 未注册`)
  const bars = Array.from({ length: mainCount }, (_value, index) => ({
    timestamp: START + index * mainStep,
    open: 100 + index,
    high: 101 + index,
    low: 99 + index,
    close: 100 + index,
    volume: 10,
  }))
  // 明细窗口贴住最后一根主图 K 线：日线跨 12 天、周线跨约 2 根。
  const end = START + (mainCount - 1) * mainStep + mainStep / 2
  const details = Array.from({ length: DETAIL_WINDOW / detailStep }, (_value, index) =>
    detailBar(end - DETAIL_WINDOW + index * detailStep, index),
  )
  const market = {
    symbol: 'TEST',
    optionUnderlying: null,
    time: { period, session: { timeZone: 'UTC', sessions: [{ open: 0, close: 1440 }] } },
    loadBars: async () => details,
    loadOptionLevels: async () => [],
    loadOptionVolHistory: async () => [],
    loadOptionHistorical: async () => [],
  }
  try {
    return summarize(await runtime.compute(bars, { rowSize: 4 }, market))
  } finally {
    service.dispose()
    vi.unstubAllGlobals()
  }
}

describe('SVP / PVP 主图周期', () => {
  it.each(CASES)('$name 在 $period 主图上产出分布且不超绘图上限', async (item) => {
    const summary = await compute(
      item.name,
      item.period,
      item.mainStep,
      item.mainCount,
      item.detailStep,
    )
    expect(summary.backgrounds).toBeGreaterThan(0)
    expect(summary.backgrounds).toBeLessThanOrEqual(8)
    expect(summary.lines).toBeGreaterThan(0)
    expect(summary.rectangles).toBeLessThanOrEqual(DRAWING_LIMIT)
  }, 120_000)
})
