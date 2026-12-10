/**
 * 回归：活动期 POC 标签每轮重算前回收，不会随主图根数累积。
 *
 * 活动期每根 K 线都重建图元；如果标签不在回收列表里，累计到 label 上限后
 * 会淘汰最早的对象，表现为历史期标签消失或整期缺图。
 */
import { readFileSync } from 'node:fs'
import { createDefinitionRegistry } from '@363045841yyt/klinechart-core'
import { describe, expect, it, vi } from 'vitest'
import { NodeScriptWorker } from '../../../../script/src/worker/__tests__/nodeWorker.js'
import { createScriptService } from '../impl/createScriptService.js'
import { readDrawings } from './helpers/scriptResult.js'
import { testScriptPool } from './helpers/scriptTestPool.js'

const DAY = 86_400_000
const START = Date.UTC(2025, 0, 1)
const KEEP_PERIODS = 4

/** 判断是否为非空对象；绘图对象来自 Worker，结构先收窄再取值。 */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

/** 每个自然月换一段价格，确保阶段边界可分辨。 */
function detail(index: number) {
  const close = 100 + index * 0.5
  return {
    time: START + index * DAY,
    open: close,
    high: close + 1,
    low: close - 1,
    close,
    volume: 10,
  }
}

describe('PVP 活动期标签回收', () => {
  it('逐根推进时标签数量保持在保留期数内', async () => {
    vi.stubGlobal('Worker', NodeScriptWorker)
    const source = readFileSync(
      new URL('../../../../script/scripts/pvp.ts', import.meta.url),
      'utf8',
    )
    const definitions = createDefinitionRegistry()
    const service = await createScriptService([], {
      definitions,
      persistence: { load: async () => null, save: async () => true },
      builtinSources: [source],
      createWorkerPool: testScriptPool,
    })
    const runtime = definitions.getDefinition('PVP')?.runtime
    if (!runtime) throw new Error('PVP 未注册')

    const details = Array.from({ length: 200 }, (_value, index) => detail(index))
    const bars = details.map((item) => ({
      timestamp: item.time,
      open: item.open,
      high: item.high,
      low: item.low,
      close: item.close,
      volume: item.volume,
    }))
    const market = {
      symbol: 'TEST',
      optionUnderlying: null,
      time: { period: 'D', session: { timeZone: 'UTC', sessions: [{ open: 0, close: 1440 }] } },
      loadBars: async () => details,
      loadOptionLevels: async () => [],
      loadOptionVolHistory: async () => [],
      loadOptionHistorical: async () => [],
    }
    const session = runtime.createCompute?.()
    if (!session) throw new Error('PVP 缺少会话级计算入口')

    try {
      let output: unknown
      for (let index = 1; index <= bars.length; index++) {
        output = await session(
          bars.slice(0, index),
          { keepPeriods: KEEP_PERIODS },
          market,
          {
            kind: index === 1 ? 'reset' : 'append',
            start: Math.max(0, index - 1),
            revision: index,
          },
          undefined,
        )
      }
      const labels = readDrawings(output).filter((item) => isRecord(item) && item.kind === 'label')
      // 保留 4 期 + 活动期；标签不该按 200 根主图累积。
      expect(labels.length).toBeGreaterThan(0)
      expect(labels.length).toBeLessThanOrEqual(KEEP_PERIODS + 1)
    } finally {
      service.dispose()
      vi.unstubAllGlobals()
    }
  }, 60_000)
})
