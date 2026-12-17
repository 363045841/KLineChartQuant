/**
 * 导航命令门面：把时间窗口、最新端、手势平移和历史数据语义转换成视口命令。
 *
 * 这里不计算几何，也不缓存派生位置；所有写入都交给视口状态所有者。
 */

import type { SymbolSpec } from '../../data/symbolSpec.js'
import type { KLineData } from '../../foundation/types/price.js'
import type { ViewportStateModule } from '../state/viewportState.js'
import { visibleTimeRange } from './timeNavigation.js'
import type { SeriesViewportMemory } from './viewMemory/index.js'

/** 导航命令所需依赖。 */
export interface TimeNavigationDeps {
  readonly viewport: ViewportStateModule
  readonly bars: () => readonly KLineData[]
  readonly initialZoomLevel: number
  readonly memory: SeriesViewportMemory
}

/** 时间窗口、平移与视口记忆的领域命令入口。 */
export class ChartTimeNavigation {
  constructor(private readonly deps: TimeNavigationDeps) {}

  /** 提交一个声明式时间窗口，不依赖当前是否可测量。 */
  frame(fromTime: number, toTime: number): boolean {
    return this.deps.viewport.commands.showTimeWindow(fromTime, toTime)
  }

  /** 回到初始缩放并贴住最新端。 */
  reset(): void {
    this.deps.viewport.commands.followLatest(this.deps.initialZoomLevel)
  }

  /** 保持当前生效缩放，贴住最新端；没有有效投影时拒绝。 */
  scrollToLatest(): void {
    const current = this.deps.viewport.readonly.projected.peek()
    if (current) this.deps.viewport.commands.followLatest(current.level)
  }

  /** 用户平移：像素坐标由视口所有者换算并夹取。 */
  panTo(scroll: number): boolean {
    return this.deps.viewport.commands.panTo(scroll)
  }

  /** 左侧前插历史数据：只平移槽位意图，声明式导航保持不变。 */
  historyPrepended(count: number): void {
    this.deps.viewport.commands.historyPrepended(count)
  }

  /** 记录当前可见时间区间；没有有效投影时跳过。 */
  save(spec: SymbolSpec): void {
    const snapshot = this.deps.viewport.readonly.viewSnapshot.peek()
    if (!snapshot) return
    const range = visibleTimeRange(snapshot, this.deps.bars())
    if (range) this.deps.memory.save(spec, range)
  }
}
