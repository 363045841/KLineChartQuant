/**
 * 回归：运行时重建（参数变化）与追加同时发生时，SVP 分布必须整段重算。
 *
 * 会话重建后只剩空状态；如果继续按追加尾根重放，逐 bar 累积的成交量分布
 * 只会从最新一根开始，表现为分布断在图半途、最新段没有分布。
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
/** 明细起点；UTC 自然日与 SVP 的默认交易日切分一致。 */
const START = Date.UTC(2026, 10, 9)
const BACKGROUND = '@token:volumeProfile.boxBackground'

/** 一根 1 分钟明细；收盘价按天分层，两期分布的形状不同。 */
function detail(index: number) {
  const close = 100 + Math.floor(index / 1440) * 10 + (index % 1440) * 0.01
  return {
    time: START + index * MINUTE,
    open: close,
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

/**
 * 把矩形归一化成「填充色 + 时间跨度」的可比较键。
 *
 * @param result 一次计算的输出
 * @returns 排序后的矩形键；非矩形对象被忽略
 */
function rectangleKeys(result: unknown): string[] {
  return readDrawings(result)
    .flatMap((item) => {
      if (!isRecord(item) || item.kind !== 'rectangle') return []
      const anchors = Array.isArray(item.anchors) ? item.anchors : []
      const times = anchors.flatMap((anchor) =>
        isRecord(anchor) && typeof anchor.time === 'number' ? [anchor.time] : [],
      )
      if (times.length === 0) return []
      const style = isRecord(item.style) ? item.style : {}
      const fill = typeof style.fill === 'string' ? style.fill : ''
      return [`${fill}|${Math.min(...times)}|${Math.max(...times)}`]
    })
    .sort()
}

/** 每期分布的背景矩形键；用于确认两期都在。 */
function backgrounds(result: unknown): string[] {
  return rectangleKeys(result).filter((key) => key.startsWith(`${BACKGROUND}|`))
}

describe('SVP 运行时重建后的分布完整性', () => {
  it('参数变化与追加同时发生时整段重算，分布不截断', async () => {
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

    // 4 天 1 分钟明细；主图取最后 2 天的 5 分钟 K 线。
    const details = Array.from({ length: 4 * 1440 }, (_value, index) => detail(index))
    const mainStart = START + 2 * DAY
    const allBars = Array.from({ length: 2 * 288 }, (_value, index) =>
      mainBar(
        mainStart + index * 5 * MINUTE,
        100 + Math.floor(index / 288) * 10 + (index % 288) * 0.01,
      ),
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
    const session = runtime.createCompute?.()
    if (!session) throw new Error('SVP 缺少会话级计算入口')

    try {
      // 默认参数算到倒数第二根；最后一根到达时同时改行数，触发会话重建。
      await session(
        allBars.slice(0, -1),
        {},
        market,
        { kind: 'reset', start: 0, revision: 1 },
        undefined,
      )
      const rebuilt = await session(
        allBars,
        { rowSize: 90 },
        market,
        { kind: 'append', start: allBars.length - 1, revision: 2 },
        undefined,
      )
      // 同一份行情的全新会话给出基准几何；重建后的增量结果必须与它一致。
      const fresh = await runtime.compute(allBars, { rowSize: 90 }, market)
      // 背景铺满各自那一期；缺一期或从半途断开都会在这里暴露。
      expect(backgrounds(fresh)).toEqual([
        `${BACKGROUND}|1794355200000|1794441600000`,
        `${BACKGROUND}|1794441600000|1794528000000`,
      ])
      expect(rectangleKeys(rebuilt)).toEqual(rectangleKeys(fresh))
    } finally {
      service.dispose()
      vi.unstubAllGlobals()
    }
  }, 30_000)
})
