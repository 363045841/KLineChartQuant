/**
 * 足迹分页缓存：只保存按 bar 聚合结果与历史覆盖，不再持有请求队列或实时调度。
 *
 * 取数顺序由 FootprintController 的单循环决定：先补可见历史，覆盖完再刷当前 bar。
 */
import {
  asReadonlySignal,
  createSignal,
  type ReadonlySignal,
} from '../../../foundation/reactivity/signal.js'
import type { FootprintBar, FootprintRange, FootprintSeries, FootprintSnapshot } from '../types.js'

/** 两个 bar 的结构等价；内容未变时不发布新修订。 */
function sameBar(left: FootprintBar, right: FootprintBar): boolean {
  if (left.cells.length !== right.cells.length) return false
  for (let index = 0; index < left.cells.length; index++) {
    const a = left.cells[index]
    const b = right.cells[index]
    if (
      a === undefined ||
      b === undefined ||
      a.tier !== b.tier ||
      a.price !== b.price ||
      a.bid !== b.bid ||
      a.ask !== b.ask ||
      a.bidTurnover !== b.bidTurnover ||
      a.askTurnover !== b.askTurnover
    )
      return false
  }
  return true
}

/** 缓存依赖；fetch 由服务层绑定到具体品种与档位。 */
export interface FootprintBucketStoreOptions {
  readonly fetch: (
    ranges: ReadonlyArray<FootprintRange>,
    signal: AbortSignal,
  ) => Promise<FootprintSeries>
}

/** 足迹桶缓存；每次 load 由调用方串行发起。 */
export class FootprintBucketStore {
  private readonly bars = new Map<number, FootprintBar>()
  private readonly covered = new Set<number>()
  private readonly controller = new AbortController()
  private readonly signal = createSignal<FootprintSnapshot>({ revision: 0, bars: new Map() })
  private revision = 0
  private disposed = false

  /** 只读快照；消费者按引用判断更新。 */
  readonly snapshot: ReadonlySignal<FootprintSnapshot> = asReadonlySignal(this.signal)

  constructor(private readonly options: FootprintBucketStoreOptions) {}

  /**
   * 取一批区间并合并；cover 为 true 时标记历史覆盖。
   *
   * 调用方保证同一时刻只有一个在途请求；本方法不做队列或优先级决策。
   */
  async load(ranges: ReadonlyArray<FootprintRange>, cover: boolean): Promise<void> {
    if (this.disposed) return
    const series = await this.options.fetch(ranges, this.controller.signal)
    if (this.disposed) return
    // 覆盖事实来自请求区间，而不是响应里是否恰好返回了空 bar；否则无成交的 bar 会被无限重试。
    if (cover) for (const range of ranges) this.covered.add(range.from)
    let changed = false
    for (const bar of series.bars) {
      const previous = this.bars.get(bar.timestamp)
      if (previous !== undefined && sameBar(previous, bar)) continue
      this.bars.set(bar.timestamp, bar)
      changed = true
    }
    if (changed) this.publish()
  }

  /** 该 bar 的历史是否已覆盖；实时刷新不改变覆盖。 */
  has(timestamp: number): boolean {
    return this.covered.has(timestamp)
  }

  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    this.controller.abort()
    this.bars.clear()
    this.covered.clear()
  }

  /** 发布新快照；bars 复制为只读 Map，避免消费者看到后续写入。 */
  private publish(): void {
    this.revision += 1
    this.signal.set({ revision: this.revision, bars: new Map(this.bars) })
  }
}
