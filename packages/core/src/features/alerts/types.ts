/**
 * 警报公共契约。
 *
 * 警报只是计算结果的消费者：条件由脚本定义，服务负责频率、冷却、过期、
 * 触发记录与投递；视图与 UI 不参与判断。
 *
 * 规则与触发记录分开存放：规则可编辑，触发记录只追加。
 */
import type { ReadonlySignal } from '../../foundation/reactivity/signal.js'
import type { SymbolSpec } from '@/data/symbolSpec.js'
import type { InstrumentDescriptor } from '@/data/provider/types.js'
import type { CalculationInputs } from '../../engine/calculation/index.js'
import type { AlertLineBinding, ScriptAlertFrequency } from '@363045841yyt/klinechart-plot-contracts'

export type AlertRuleId = string

/** 创建入口选择的实例编辑器。 */
type AlertEditorKind = 'price-alert' | 'script'
export const PRICE_ALERT_ID = 'PriceAlert'

/** 触发频率，规则未设置时使用脚本声明。 */
export type AlertFrequency = ScriptAlertFrequency

/** 投递渠道。 */
export type AlertChannel = 'in-app' | 'sound'

/** 状态推导结果；不落盘。 */
export type AlertStatus = 'active' | 'triggered' | 'expired' | 'error' | 'paused'

/** 一条警报规则；绑定品种由完整 instrument、周期与复权三部分确定。 */
export interface AlertRule {
  readonly id: AlertRuleId
  readonly name: string
  readonly editorKind: AlertEditorKind
  /** 被引用的警报脚本定义身份。 */
  readonly definitionId: string
  /** 用户设定的参数值；求值时与脚本当前默认值合并。 */
  readonly inputs: CalculationInputs
  readonly instrument: InstrumentDescriptor
  readonly period: string
  readonly adjust: string
  /** 投递正文模板，支持 {{ticker}} {{exchange}} {{interval}} {{name}} {{open}} {{high}} {{low}} {{close}} {{volume}} {{time}} {{timenow}} {{condition}} {{level}} {{message}}。 */
  readonly message: string
  readonly channels: readonly AlertChannel[]
  /** 用户是否已启用规则。 */
  readonly enabled: boolean
  readonly frequency?: AlertFrequency
  /** 一次性警报进入终态的时间，独立于可清理的触发记录。 */
  readonly completedAt?: number
  /** 两次触发的最小间隔；缺省不限。 */
  readonly cooldownMs?: number
  /** 绝对时间戳；从该时刻起拒绝触发。 */
  readonly expiresAt?: number
  readonly createdAt: number
  /** 最近一次执行失败；运行时状态，不落盘。 */
  readonly lastError?: string
}

/** create / update 入参：没有身份、创建时间与运行态字段。 */
export interface AlertDraft {
  readonly name: string
  readonly editorKind: AlertEditorKind
  readonly definitionId: string
  readonly inputs: CalculationInputs
  readonly instrument: InstrumentDescriptor
  readonly period: string
  readonly adjust: string
  readonly message: string
  readonly channels: readonly AlertChannel[]
  readonly cooldownMs?: number
  readonly expiresAt?: number
  readonly enabled?: boolean
  readonly frequency?: AlertFrequency
}

/** 编辑器类型在创建时确定，null 显式清除结束时间。 */
type AlertRulePatch = Partial<Omit<AlertDraft, 'editorKind' | 'expiresAt'>> & {
  readonly expiresAt?: number | null
}

/** 一条可见警报线。通道的两条线共享同一个 ruleId。 */
export interface AlertLine {
  readonly ruleId: AlertRuleId
  readonly calculationKey: string
  readonly plotId: string
  readonly instrument: Pick<InstrumentDescriptor, 'id' | 'source'>
  readonly adjust: string
  readonly price: number
  /** 脚本输出的警报线说明；没有声明时为空，不回退到规则名称。 */
  readonly condition: string
  /** 与本条线一起计算的输入值，以及脚本声明的编辑范围。 */
  readonly alertInput?: AlertLineBinding & {
    readonly value: number
    readonly step: number
    readonly min?: number
    readonly max?: number
  }
}

/** 一条触发记录；只追加，不可编辑。 */
export interface AlertTrigger {
  /** 存储自增主键；只用于列表 key 与排序。 */
  readonly id: number
  readonly ruleId: AlertRuleId
  /** 触发瞬间的墙钟时间。 */
  readonly triggeredAt: number
  /** 事件所在 bar 的时间，用于图上定位与按 bar 去重。 */
  readonly barTime: number
  /** 触发时的品种与周期快照；规则之后改名或换绑都不影响历史。 */
  readonly ticker: string
  readonly period: string
  readonly price: number
  /** 触发瞬间渲染好的投递文案。 */
  readonly message: string
}

/** 追加触发记录时还没有存储主键。 */
export type AlertTriggerDraft = Omit<AlertTrigger, 'id'>

/** 规则仓库：一行一条规则。 */
export interface AlertRuleRepository {
  list(): Promise<readonly AlertRule[]>
  put(rule: AlertRule): Promise<void>
  remove(id: AlertRuleId): Promise<void>
}

/** 一次追加的结果：新记录与裁剪后的完整窗口。 */
export interface AlertTriggerWindow {
  readonly trigger: AlertTrigger
  readonly triggers: readonly AlertTrigger[]
}

/** 触发仓库：只追加、按全局窗口裁剪、可按规则清空。 */
export interface AlertTriggerRepository {
  /** 从新到旧返回当前窗口。 */
  list(): Promise<readonly AlertTrigger[]>
  /** 一次性警报的规则终态与本次记录同事务落盘。 */
  append(trigger: AlertTriggerDraft, completed?: AlertRule): Promise<AlertTriggerWindow>
  /** 清空全部或某条规则的记录，返回剩余窗口。 */
  clear(ruleId?: AlertRuleId): Promise<readonly AlertTrigger[]>
}

/** 宿主提供的一整套警报存储；服务释放时一并关闭。 */
export interface AlertStore {
  readonly rules: AlertRuleRepository
  readonly triggers: AlertTriggerRepository
  dispose(): Promise<void>
}

export interface AlertService {
  readonly rules: ReadonlySignal<readonly AlertRule[]>
  readonly triggers: ReadonlySignal<readonly AlertTrigger[]>
  readonly lines: ReadonlySignal<readonly AlertLine[]>

  create(draft: AlertDraft): AlertRule
  update(id: AlertRuleId, patch: AlertRulePatch): AlertRule
  remove(id: AlertRuleId): void
  get(id: AlertRuleId): AlertRule | null
  /** 尚未发布参考线的计算任务身份。 */
  pendingLineKey(id: AlertRuleId): string | undefined
  list(query?: { symbol?: SymbolSpec; status?: AlertStatus }): readonly AlertRule[]
  setEnabled(id: AlertRuleId, enabled: boolean): AlertRule
  clearHistory(ruleId?: AlertRuleId): void
  subscribeNotifications(
    channel: AlertChannel,
    listener: (trigger: AlertTrigger) => void,
  ): () => void
  dispose(): Promise<void>
}
