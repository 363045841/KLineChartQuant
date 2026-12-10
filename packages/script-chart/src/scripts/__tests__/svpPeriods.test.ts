/**
 * 回归：SVP 的保留期数必须真的画满，不能被绘图预算或首屏数据悄悄削掉。
 *
 * 每期占用 `行数 × 2 + 1` 个矩形（上/下两条直方条 + 1 个背景），
 * 契约上限是 2000（`MAX_DRAWING_COUNT`）。行数 120、8 期正好 1928，未越界；
 * 一旦预算算法改成「先减期数」，或活动期重建泄漏图元，这里会先红。
 */

import { readFileSync } from 'node:fs'
import { createDefinitionRegistry } from '@363045841yyt/klinechart-core'
import { describe, expect, it, vi } from 'vitest'
import { NodeScriptWorker } from '../../../../script/src/worker/__tests__/nodeWorker.js'
import { createScriptService } from '../impl/createScriptService.js'
import { readDrawings } from './helpers/scriptResult.js'
import { testScriptPool } from './helpers/scriptTestPool.js'

const MINUTE = 60_000
const DAY = 86_400_000
const START = Date.UTC(2026, 10, 9)
const BACKGROUND = '@token:volumeProfile.boxBackground'
/** 契约上限：单个指标的绘图对象数。 */
const DRAWING_LIMIT = 2000

/** 一根 1 分钟明细；奇偶分钟涨跌交替，保证每行同时有上、下两份成交量。 */
function detail(index: number) {
  const close = 100 + Math.floor(index / 1440) * 10 + (index % 1440) * 0.01
  const up = index % 2 === 0
  return {
    time: START + index * MINUTE,
    open: up ? close - 0.2 : close + 0.2,
    high: close + 0.5,
    low: close - 0.5,
    close,
    volume: 10,
  }
}

/** 一根 5 分钟主图 K 线。 */
function mainBar(time: number, close: number) {
  return { timestamp: time, open: close, high: close + 1, low: close - 1, close, volume: 10 }
}

/** 判断是否为非空对象；绘图对象来自 Worker，结构先收窄再取值。 */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

/** 统计矩形总数与背景覆盖的期数（每期一个背景矩形）。 */
function countPeriods(result: unknown): { rectangles: number; periods: number } {
  const starts = new Set<number>()
  let rectangles = 0
  for (const item of readDrawings(result)) {
    if (!isRecord(item) || item.kind !== 'rectangle') continue
    rectangles++
    const style = isRecord(item.style) ? item.style : {}
    if (style.fill !== BACKGROUND) continue
    const anchors = Array.isArray(item.anchors) ? item.anchors : []
    const times = anchors.flatMap((anchor) =>
      isRecord(anchor) && typeof anchor.time === 'number' ? [anchor.time] : [],
    )
    if (times.length > 0) starts.add(Math.min(...times))
  }
  return { rectangles, periods: starts.size }
}

/** 8 整天 + 第 9 天半天的 5 分钟主图；明细覆盖 10 天。 */
const MAIN_BARS = 8 * 288 + 600

async function computeSvp(params: Record<string, number>) {
  vi.stubGlobal('Worker', NodeScriptWorker)
  const source = readFileSync(new URL('../../../../script/scripts/svp.ts', import.meta.url), 'utf8')
  const definitions = createDefinitionRegistry()
  const service = await createScriptService([], {
    definitions,
    persistence: { load: async () => null, save: async () => true },
    builtinSources: [source],
    createWorkerPool: testScriptPool,
  })
  const runtime = definitions.getDefinition('SVP')?.runtime
  if (!runtime) throw new Error('SVP 未注册')
  const details = Array.from({ length: 10 * 1440 }, (_value, index) => detail(index))
  const bars = Array.from({ length: MAIN_BARS }, (_value, index) =>
    mainBar(START + index * 5 * MINUTE, 100 + Math.floor(index / 288) * 10 + (index % 288) * 0.01),
  )
  const market = {
    symbol: 'TEST',
    optionUnderlying: null,
    time: { period: '5', session: { timeZone: 'UTC', sessions: [{ open: 0, close: 1440 }] } },
    loadBars: async () => details,
    loadOptionLevels: async () => [],
    loadOptionVolHistory: async () => [],
    loadOptionHistorical: async () => [],
  }
  try {
    return await runtime.compute(bars, params, market)
  } finally {
    service.dispose()
    vi.unstubAllGlobals()
  }
}

describe('SVP 保留期数', () => {
  it.each([
    ['默认行数 100', {}],
    ['行数 120（原默认值）', { rowSize: 120 }],
  ])('%s 时 8 期全部画出，且不超绘图对象上限', async (_label, params) => {
    const { rectangles, periods } = countPeriods(await computeSvp({ keepPeriods: 8, ...params }))
    expect(periods).toBe(8)
    expect(rectangles).toBeLessThanOrEqual(DRAWING_LIMIT)
  }, 120_000)
})
