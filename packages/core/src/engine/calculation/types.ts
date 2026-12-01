/**
 * 计算层公共契约：数据身份、计算请求、结果与消费者。
 *
 * 计算层只认识行情数据与脚本定义，不认识图表、Pane 或视口；
 * 图表与警报都只是计算结果的消费者。
 */
import type {
  AlertLineReference,
  ComputeChange,
  IndicatorMarketContext,
  ScriptAlertEvent,
  ScriptRealtimeBar,
} from '@363045841yyt/klinechart-plot-contracts'
import type { BarsSelection } from '@/data/buffer/seriesSelection.js'
import type { KLineData } from '@/foundation/types/price.js'
import type { ScriptMarketIdentity } from '../data/series/types.js'

/** 行情序列键；结果仓库与调度都按它隔离不同数据。 */
export type FeedKey = string

/** 消费者内部的计算键；同一 feed 内唯一。 */
export type CalculationKey = string

/** 一次行情更新；修订号是结果是否有效的唯一判据。 */
export interface FeedSnapshot {
  readonly identity: BarsSelection
  readonly dataRevision: number
  readonly timestamps: readonly number[]
  readonly data: readonly KLineData[]
  /** 本次行情的变化；执行器据此决定从哪根重算。 */
  readonly change: ComputeChange
  readonly realtime?: ScriptRealtimeBar
  /** 品种独立于活动图表时提供该行情的取数上下文。 */
  readonly market?: ScriptMarketIdentity
}

/** 可递归编码为计算身份的输入值。 */
export interface CalculationInputObject {
  readonly [key: string]: CalculationInputValue
}

export type CalculationInputValue =
  | null
  | boolean
  | number
  | string
  | readonly CalculationInputValue[]
  | CalculationInputObject

export type CalculationInputs = Readonly<Record<string, CalculationInputValue>>

/**
 * 一个消费者对某份行情提出的计算请求。
 *
 * `key` 只在消费者内部唯一；Hub 会拼接 feed 身份后作为全局结果键。
 */
export interface CalculationRequest {
  readonly key: CalculationKey
  readonly definitionId: string
  readonly inputs: CalculationInputs
  /** 只把收盘更新交给脚本作为实时事件，其他更新仍可计算序列。 */
  readonly closeOnly?: true
  /** 等待状态上报的宿主对象身份；与计算身份无关。 */
  readonly owners?: readonly string[]
}

/** 消费者对一份行情的完整计划；空 requests 表示只等待提交事件。 */
export interface FeedPlan {
  readonly feed: FeedKey
  readonly requests: readonly CalculationRequest[]
}

/** 可跨 Worker 传输的计算错误，不携带 Error 原型或堆栈。 */
export interface CalculationFailure {
  readonly message: string
  readonly code?: string
  readonly plotId?: string
  readonly barIndex?: number
}

/** 一次计算的已提交结果；身份由结果仓库的键承担。 */
export interface CalculationResult {
  /** 消费者本地键，与请求一一对应。 */
  readonly key: CalculationKey
  readonly definitionId: string
  readonly dataRevision: number
  /** 计算时的时间轴；展示映射在消费边界生成。 */
  readonly timestamps: readonly number[]
  readonly series: unknown
  readonly realtime?: ScriptRealtimeBar
  /** 本次运行产生的警报事件；指标通常为空。 */
  readonly alerts: readonly ScriptAlertEvent[]
  /** 警报参考线与规则参数的绑定；指标为空。 */
  readonly alertReferences: readonly AlertLineReference[]
  readonly error?: CalculationFailure
}

/** 一次提交：该消费者在这份行情上的全部结果。 */
export interface CalculationCommit {
  readonly feed: FeedKey
  readonly dataRevision: number
  readonly results: ReadonlyMap<CalculationKey, CalculationResult>
}

/** 计算端口输出；序列与警报事件走同一条返回通道。 */
export interface CalculationOutput {
  readonly series: unknown
  readonly alerts?: readonly ScriptAlertEvent[]
  /** 警报参考线绑定；只有警报脚本会提供。 */
  readonly alertReferences?: readonly AlertLineReference[]
}

export type CalculationCompute = (
  data: readonly KLineData[],
  inputs: CalculationInputs,
  market?: IndicatorMarketContext,
  change?: ComputeChange,
  realtime?: ScriptRealtimeBar,
) => CalculationOutput | Promise<CalculationOutput>

/** 已注册的可计算定义；由宿主定义仓库提供。 */
export interface CalculationDefinition {
  readonly definitionId: string
  /**
   * 定义版本身份；直接来自定义注册表的元数据对象。
   *
   * 注册表在定义被替换时换新对象，因此同一身份即可判定“实现未变”，
   * 计算器可以复用；包装对象本身可以每次新建，不参与身份判断。
   */
  readonly identity: object
  /** 有状态的独立计算会话；缺省使用无状态的 compute。 */
  readonly createCompute?: () => CalculationCompute & { dispose?(): void }
  readonly compute: CalculationCompute
}

/** 计算级行情上下文端口；只供执行器读取，不承载调度状态。 */
export type CalculationMarketData = (
  bars: readonly KLineData[],
  market?: ScriptMarketIdentity,
) => IndicatorMarketContext

export interface CalculationHubOptions {
  resolveDefinition(definitionId: string): CalculationDefinition | undefined
  marketData?: CalculationMarketData
}

/** 消费者回调；同一 feed 的有效结果只提交一次。 */
export interface CalculationClientHandlers {
  onCommit?(commit: CalculationCommit): void
  /** 逐次接收计算结果。计划变更不会重放缓存。 */
  onResult?(feed: FeedKey, result: CalculationResult): void
  onPending?: (owners: readonly string[], pending: boolean) => void
  onError?: (error: unknown) => void
}

/** 一个消费者句柄；计划变化时整份替换，不做增量补丁。 */
export interface CalculationClient {
  setPlan(plan: readonly FeedPlan[]): void
  dispose(): void
}

export interface CalculationHub {
  createClient(id: string, handlers: CalculationClientHandlers): CalculationClient
  /** 覆盖一份行情；同一 feed 的新修订会淘汰旧结果并重新排队。 */
  updateFeed(snapshot: FeedSnapshot): void
  /** 该序列是否还有未完成的计算；行情推送据此做背压，避免逐帧积压。 */
  busy(feed: FeedKey): boolean
  /** 该序列最近一次计算耗时（毫秒）；用于决定盘中是否值得逐帧刷新。 */
  cost(feed: FeedKey): number | undefined
  readDataRevision(feed: FeedKey): number | undefined
  /** 移除一份行情；该序列的结果、任务与租约一并释放。 */
  removeFeed(feed: FeedKey): void
  /** 预览计算：不进入任何消费者的提交，结果按 LRU 保留。 */
  submit(
    feed: FeedKey,
    request: CalculationRequest,
    signal: AbortSignal,
  ): Promise<CalculationResult>
  /** 读取已存结果；不会触发计算，也不保证该行情上的全部请求都已就绪。 */
  peek(feed: FeedKey, key: CalculationKey): CalculationResult | undefined
  /** 定义被替换时丢弃对应结果与计算器，并让消费者重新提交。 */
  invalidateDefinitions(definitionIds: readonly string[]): void
  dispose(): void
}
