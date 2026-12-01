/**
 * 指标实例渲染绑定契约。
 *
 * renderer 与 scale renderer 在创建时绑定自己的 instanceId；实例清单、实例状态
 * 与帧内投影都通过这里定义的契约读取，不依赖旧 scheduler。
 */
import type { TimeframeVisibility } from '@363045841yyt/klinechart-plot-contracts'
import type { IndicatorRenderStateReader } from '@/foundation/plugin/index.js'

/** 提供帧外实例状态读取的服务键；值类型为 `IndicatorRenderStateReader`。 */
export const INDICATOR_INSTANCE_STATE_SERVICE = 'indicatorInstanceStateReader'

/** 提供当前启用指标实例清单的服务键。 */
export const INDICATOR_INSTANCE_CATALOG_SERVICE = 'indicatorInstanceCatalog'

/**
 * 指标实例唯一的运行时状态。
 *
 * 只表达「当前计算身份是否已有可展示结果」，不表达计算任务是否正在执行：
 * 行情更新、实时帧与追加历史沿用已提交结果，因此不会回到 loading。
 */
export const INDICATOR_INSTANCE_STATUS = Object.freeze({
  /** 当前计算身份还没有已提交结果，等待首个提交。 */
  loading: 'loading',
  /** 当前计算身份已有可展示的已提交结果。 */
  ready: 'ready',
  /** 最近一次提交的结果携带错误。 */
  error: 'error',
} as const)

/** 实例状态的完整快照；状态与错误原因来自同一份提交，消费方不再分别推导。 */
export type IndicatorInstanceState =
  | { readonly status: 'loading' }
  | { readonly status: 'ready' }
  | { readonly status: 'error'; readonly error: string }

/** 没有等待中计算时的状态；渲染型实例与未进入计划的实例共用。 */
export const READY_INDICATOR_STATE: IndicatorInstanceState = Object.freeze({
  status: INDICATOR_INSTANCE_STATUS.ready,
})

/**
 * 唯一的实例状态推导。
 *
 * @param hasResult 当前计算身份是否已有已提交结果
 * @param error 已提交结果的错误消息；没有错误时传 null
 * @returns 等待首个结果、就绪或错误三态之一
 */
export function resolveIndicatorState(
  hasResult: boolean,
  error: string | null,
): IndicatorInstanceState {
  if (!hasResult) return { status: INDICATOR_INSTANCE_STATUS.loading }
  return error === null ? READY_INDICATOR_STATE : { status: INDICATOR_INSTANCE_STATUS.error, error }
}

/** 图例等消费者需要的最小实例描述。 */
export interface IndicatorInstanceDescriptor {
  readonly instanceId: string
  readonly definitionId: string
  readonly paneId: string
  /** 同一 Pane 内的显示顺序。 */
  readonly ordinal: number
  /** 指标是否被隐藏：隐藏时图例保留但置灰。 */
  readonly hidden: boolean
  /** 当前计算身份的运行时状态；图例据此显示加载圈或错误。 */
  readonly state: IndicatorInstanceState
  readonly timeframeVisibility?: TimeframeVisibility | undefined
  readonly inputs: Readonly<Record<string, unknown>>
}

/** 当前启用实例清单服务。 */
export interface IndicatorInstanceCatalog {
  /** 全部用户可见实例，按工作区实例顺序。 */
  listInstances(): ReadonlyArray<IndicatorInstanceDescriptor>
  /** 指定 pane 的实例；一个 pane 可以有多条。 */
  listPaneInstances(paneId: string): ReadonlyArray<IndicatorInstanceDescriptor>
}
