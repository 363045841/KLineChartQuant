/**
 * 共享运行时契约：行情、定义、计算与取数服务的唯一组合。
 *
 * 不持有图表、宿主席位或 UI；Chart、Alert 与计算都是它的消费者。
 */
import type { MarketDataContext } from '@/data/management/context.js'
import type { MarketDataService } from '@/data/service/index.js'
import type { CalculationHub } from '../calculation/index.js'
import type { MarketSessionRegistry } from '@/foundation/config/marketSession/marketSessionRegistry.js'
import type { MarketSessionConfig } from '@/foundation/utils/sessionTimeLabels.js'
import type { Clock } from '@/foundation/utils/clock.js'
import type { DefinitionRegistry } from '../indicators/registry/index.js'
import type { OptionFeed } from '../calculation/market/types.js'

export interface MarketRuntimeOptions {
  readonly market: MarketDataContext
  readonly definitions: DefinitionRegistry
  /** 图表级市场时段覆盖；数据源声明仍由运行时统一合并。 */
  readonly marketSessions?: Readonly<Record<string, MarketSessionConfig>>
  /** 宿主持有的时钟；时间相关查询不读取全局时间。 */
  readonly clock: Clock
  /** 宿主持有的期权数据端；没有期权数据环境不传，运行时按空端口处理。 */
  readonly optionFeed?: OptionFeed
}

export interface MarketRuntime {
  readonly market: MarketDataContext
  readonly definitions: DefinitionRegistry
  readonly calculation: CalculationHub
  readonly marketSessions: MarketSessionRegistry
  /** 唯一取数入口；图表、计算与警报共用。 */
  readonly data: MarketDataService
  /** 运行时唯一的时间来源；所有消费者共用同一份时钟。 */
  readonly clock: Clock
  /** 期权数据端；构造时已归一化，读取路径直接使用，不再判空。 */
  readonly optionFeed: OptionFeed
  dispose(): void
}
