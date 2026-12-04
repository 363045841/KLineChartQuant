/**
 * 足迹控制器：只执行副作用——按状态需求建/换序列、单循环取数、提交快照。
 *
 * 能力、档位、需求与渲染投影都在 FootprintState 的 computed 里；这里不再推导状态。
 */
import type { FootprintSnapshot } from '@/data/footprint/types.js'
import type { FootprintRange } from '@/data/footprint/types.js'
import type { FootprintOptions, FootprintSeriesHandle } from '@/data/service/index.js'
import type { FootprintDemand } from '@/engine/state/footprintState.js'
import type { SymbolSpec } from '@/data/symbolSpec.js'
import type { ReadonlySignal } from '@/foundation/reactivity/signal.js'

/** 历史每批的 bar 数；首批越小，视口左边缘越早出现。 */
const HISTORY_BATCH = 16

/** 当前 bar 的刷新间隔；足迹只需要亚秒级刷新。 */
const POLL_INTERVAL_MS = 400

/** 长周期开放 bar 的扫描更贵：只随循环低频刷新，避免重复扫大区间。 */
const LONG_POLL_INTERVAL_MS = 5_000

/** 不超过这个周期的开放 bar 才按 400ms 刷新；更长周期走低频。 */
const MAX_POLL_PERIOD_MS = 5 * 60 * 1000

/** 历史批次失败后的重试等待；连续失败两次后冷却，避免阻塞其他可见 bar。 */
const RETRY_COOLDOWN_MS = 1_000
const FAILED_RETRY_MS = 30_000

/** 控制器只需要足迹序列入口；MarketDataService 直接满足这个结构。 */
export interface FootprintDataPort {
  footprint(spec: SymbolSpec, options: FootprintOptions): FootprintSeriesHandle
}

/** 控制器依赖：状态需求是唯一输入，快照是唯一输出。 */
export interface FootprintControllerDeps {
  readonly data: FootprintDataPort
  readonly demand$: ReadonlySignal<FootprintDemand>
  readonly setSnapshot: (snapshot: FootprintSnapshot) => void
  readonly scheduleDraw: () => void
}

/** 控制器只有生命周期，没有可读状态。 */
export interface FootprintController {
  dispose(): void
}

/** 循环下一步：补历史、刷当前 bar，或等待状态变化。 */
type FootprintStep =
  | { readonly kind: 'history'; readonly ranges: ReadonlyArray<FootprintRange> }
  | { readonly kind: 'live'; readonly range: FootprintRange; readonly periodMs: number }
  | { readonly kind: 'idle' }

/** 创建控制器；订阅需求状态并启动唯一调度循环。 */
export function createFootprintController(deps: FootprintControllerDeps): FootprintController {
  let series: FootprintSeriesHandle | null = null
  let seriesKey = ''
  let unsubscribeSeries: (() => void) | null = null
  let wake: (() => void) | null = null
  let failures = new Map<number, number>()
  let failed = new Map<number, number>()
  let reportedError = false
  let disposed = false

  /** 释放当前序列；失败冷却随序列一起丢弃。 */
  function teardownSeries(): void {
    unsubscribeSeries?.()
    unsubscribeSeries = null
    series?.dispose()
    series = null
    seriesKey = ''
    failures = new Map()
    failed = new Map()
    reportedError = false
  }

  /** 需求变化时同步序列生命周期；取数由循环负责。 */
  function onDemand(demand: FootprintDemand): void {
    if (disposed) return
    if (demand.kind !== 'active') {
      teardownSeries()
      wakeLoop()
      return
    }
    if (series === null || demand.seriesKey !== seriesKey) {
      teardownSeries()
      try {
        series = deps.data.footprint(demand.spec, { rowSize: demand.rowSize })
      } catch (error) {
        series = null
        if (!reportedError) {
          reportedError = true
          console.error('[Footprint] series unavailable', error)
        }
        wakeLoop()
        return
      }
      seriesKey = demand.seriesKey
      unsubscribeSeries = series.snapshot.subscribe(() => {
        const current = series
        if (current === null) return
        deps.setSnapshot(current.snapshot.peek())
        deps.scheduleDraw()
      })
      deps.setSnapshot(series.snapshot.peek())
    }
    wakeLoop()
  }

  /** 计算循环的下一步；历史按需求里的升序区间取第一批未覆盖的 bar。 */
  function nextStep(
    demand: Extract<FootprintDemand, { kind: 'active' }>,
    current: FootprintSeriesHandle,
  ): FootprintStep {
    const now = Date.now()
    // 只有尚未到结束时间的 tail 才走实时刷新；已收盘时按普通历史补齐。
    const live = demand.tail !== null && now < demand.tail.to ? demand.tail : null
    const ranges: FootprintRange[] = []
    for (const range of demand.ranges) {
      if (live !== null && range.from === live.from) continue
      const retryAt = failed.get(range.from)
      if (retryAt !== undefined && retryAt > now) continue
      if (current.has(range.from)) continue
      ranges.push(range)
      if (ranges.length >= HISTORY_BATCH) break
    }
    if (ranges.length > 0) return { kind: 'history', ranges }
    if (live !== null) {
      const to = Math.min(live.to, Math.max(now, live.from + 1))
      if (to > live.from) {
        return { kind: 'live', range: { from: live.from, to }, periodMs: demand.periodMs }
      }
    }
    return { kind: 'idle' }
  }

  /** 唯一调度循环：历史优先，覆盖完再刷新当前 bar。 */
  async function runLoop(): Promise<void> {
    while (!disposed) {
      const demand = deps.demand$.peek()
      const current = series
      if (current === null || demand.kind !== 'active') {
        await waitForWake()
        continue
      }
      const step = nextStep(demand, current)
      if (step.kind === 'history') {
        try {
          await current.load(step.ranges)
          failures = new Map()
          reportedError = false
        } catch (error) {
          if (disposed || series !== current) continue
          const key = step.ranges[0]?.from
          if (key === undefined) continue
          const attempts = (failures.get(key) ?? 0) + 1
          failures.set(key, attempts)
          if (attempts >= 2) {
            // 连续失败说明该批本身不可取（例如超过扫描预算），冷却后跳过，继续补后面的可见 bar。
            const retryAt = Date.now() + FAILED_RETRY_MS
            for (const range of step.ranges) failed.set(range.from, retryAt)
            failures.delete(key)
            if (!reportedError) {
              reportedError = true
              console.error('[Footprint] load failed', error)
            }
          } else {
            await waitForWake(RETRY_COOLDOWN_MS)
          }
        }
        continue
      }
      if (step.kind === 'live') {
        try {
          await current.refresh(step.range)
        } catch {
          // 当前 bar 刷新失败保留上次内容；下一轮继续。
        }
        if (disposed) return
        await waitForWake(
          step.periodMs > MAX_POLL_PERIOD_MS ? LONG_POLL_INTERVAL_MS : POLL_INTERVAL_MS,
        )
        continue
      }
      await waitForWake()
    }
  }

  /** 唤醒循环；没有等待者时什么也不做，循环下次自行重新计算。 */
  function wakeLoop(): void {
    const resolve = wake
    wake = null
    resolve?.()
  }

  /** 等待需求变化或超时；dispose 也会通过 wakeLoop 释放。 */
  function waitForWake(ms?: number): Promise<void> {
    return new Promise((resolve) => {
      let done = false
      let timer: ReturnType<typeof setTimeout> | null = null
      const finish = () => {
        if (done) return
        done = true
        if (timer !== null) clearTimeout(timer)
        if (wake === finish) wake = null
        resolve()
      }
      wake = finish
      if (ms !== undefined) timer = setTimeout(finish, ms)
    })
  }

  const unsubscribeDemand = deps.demand$.subscribe(() => onDemand(deps.demand$.peek()))
  onDemand(deps.demand$.peek())
  void runLoop()

  return {
    dispose(): void {
      if (disposed) return
      disposed = true
      unsubscribeDemand()
      wakeLoop()
      teardownSeries()
    },
  }
}
