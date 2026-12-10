/**
 * 回归：tick 行布局按该期真实价格区间决定行数，且始终落在绘图预算内。
 *
 * 旧实现用固定 100 的价格跨度预估行数，真实区间更大时直方条被截断；
 * 这里用一个 300 点的区间确保真实行数远超预览值。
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
const START = Date.UTC(2026, 0, 5)
const DRAWING_LIMIT = 2000

/** 判断是否为非空对象；绘图对象来自 Worker，结构先收窄再取值。 */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

/** 明细价格从 100 到 400 线性上移；单期区间 300 点，按 0.01 的 tick 需要 3 万行。 */
function detail(index: number) {
  const close = 100 + (index / 1439) * 300
  return {
    time: START + index * MINUTE,
    open: close,
    high: close + 0.5,
    low: close - 0.5,
    close,
    volume: 10,
  }
}

describe('SVP tick 行布局', () => {
  it('真实区间决定行数，分布铺满价格区间且不超预算', async () => {
    vi.stubGlobal('Worker', NodeScriptWorker)
    const source = readFileSync(
      new URL('../../../../script/scripts/svp.ts', import.meta.url),
      'utf8',
    )
    const definitions = createDefinitionRegistry()
    const service = await createScriptService([], {
      definitions,
      persistence: { load: async () => null, save: async () => true },
      builtinSources: [source],
      createWorkerPool: testScriptPool,
    })
    const runtime = definitions.getDefinition('SVP')?.runtime
    if (!runtime) throw new Error('SVP 未注册')

    const details = Array.from({ length: 1440 }, (_value, index) => detail(index))
    const bars = [{ timestamp: START, open: 100, high: 400.5, low: 99.5, close: 400, volume: 10 }]
    const market = {
      symbol: 'TEST',
      optionUnderlying: null,
      tickSize: 0.01,
      time: { period: 'D', session: { timeZone: 'UTC', sessions: [{ open: 0, close: 1440 }] } },
      loadBars: async () => details,
      loadOptionLevels: async () => [],
      loadOptionVolHistory: async () => [],
      loadOptionHistorical: async () => [],
    }

    try {
      const result = await runtime.compute(bars, { rowLayout: 'ticks', rowTicks: 1 }, market)
      const rectangles = readDrawings(result).filter(
        (item) => isRecord(item) && item.kind === 'rectangle',
      )
      expect(rectangles.length).toBeGreaterThan(0)
      expect(rectangles.length).toBeLessThanOrEqual(DRAWING_LIMIT)

      // 直方条的上下边界必须覆盖整段价格区间，截断会在这里暴露。
      const prices = rectangles.flatMap((item) =>
        isRecord(item) && Array.isArray(item.anchors)
          ? item.anchors.flatMap((anchor) =>
              isRecord(anchor) && typeof anchor.price === 'number' ? [anchor.price] : [],
            )
          : [],
      )
      expect(Math.min(...prices)).toBeLessThanOrEqual(100.5)
      expect(Math.max(...prices)).toBeGreaterThanOrEqual(399)
    } finally {
      service.dispose()
      vi.unstubAllGlobals()
    }
  }, 30_000)
})
