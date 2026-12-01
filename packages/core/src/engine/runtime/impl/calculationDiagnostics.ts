/**
 * 计算链路常驻诊断：按行情序列累计推送、拦截、发布与最近耗时，定期打一行日志。
 *
 * 目的是让「指标停在某一根 K 线」这类问题不必靠临时埋点复现：日志里能直接看到
 * 某条序列收到多少帧、被门控拦掉多少、最近一次计算是否发生。
 */

/** 单条序列的累计计数；每轮日志后清零。 */
interface Counters {
  pushed: number
  gated: number
  published: number
}

/** 诊断接口；运行时不关心实现，测试可以传空实现。 */
export interface CalculationDiagnostics {
  push(feed: string): void
  gate(feed: string): void
  publish(feed: string): void
  dispose(): void
}

/** 日志前缀；排查时按它过滤控制台。 */
export const CALCULATION_DIAGNOSTICS_PREFIX = '[calc]'

/** 日志周期：太密会淹没控制台，太稀看不出停更发生的时间点。 */
const REPORT_INTERVAL_MS = 30_000

/**
 * 创建按序列聚合的诊断器。
 *
 * @param snapshot 每轮日志取一次补充状态（最近耗时、已提交修订），返回一行字符串
 * @param log 输出函数，默认 console.info
 * @param intervalMs 日志周期
 */
export function createCalculationDiagnostics(
  snapshot: (feed: string) => string,
  log: (message: string) => void = (message) => console.info(message),
  intervalMs = REPORT_INTERVAL_MS,
): CalculationDiagnostics {
  const counters = new Map<string, Counters>()

  function counterOf(feed: string): Counters {
    const existing = counters.get(feed)
    if (existing) return existing
    const created: Counters = { pushed: 0, gated: 0, published: 0 }
    counters.set(feed, created)
    return created
  }

  const timer = setInterval(() => {
    if (counters.size === 0) return
    for (const [feed, item] of counters) {
      log(
        `${CALCULATION_DIAGNOSTICS_PREFIX} ${feed} pushed=${item.pushed} gated=${item.gated} published=${item.published} ${snapshot(feed)}`,
      )
      item.pushed = 0
      item.gated = 0
      item.published = 0
    }
  }, intervalMs)
  // Node 环境下不要因为这条定时器把进程挂住。
  const maybeUnref = timer as unknown as { unref?: () => void }
  maybeUnref.unref?.()

  return {
    push(feed) {
      counterOf(feed).pushed += 1
    },
    gate(feed) {
      counterOf(feed).gated += 1
    },
    publish(feed) {
      counterOf(feed).published += 1
    },
    dispose() {
      clearInterval(timer)
      counters.clear()
    },
  }
}
