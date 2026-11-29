/**
 * 警报服务：消费计算中枢的结果，负责频率、冷却、过期、触发记录与投递。
 *
 * 规则只声明脚本、品种、参数与投递策略；触发条件完全由脚本定义。
 * 规则与触发记录分别持久化；触发只追加一条，运行态（最近触发、执行失败）
 * 只存在内存，启动时从触发记录重建。
 */
import type { SymbolSpec } from '@/data/symbolSpec.js'
import { ORIGINAL_BAR_AGGREGATION } from '@/data/provider/types.js'
import { seriesSelectionKey } from '@/data/buffer/seriesSelection.js'
import { resolveBarsSelection } from '@/data/service/index.js'
import {
  type CalculationHub,
  type CalculationInputs,
  type CalculationRequest,
  type CalculationResult,
  createCalculationKey,
  createLocalCalculationKey,
  type FeedKey,
  type ScriptAlertEvent,
} from '../../../engine/calculation/index.js'
import type { DefinitionRegistry } from '../../../engine/indicators/registry/index.js'
import { ALERT_ERROR_CODES, KLineChartError } from '../../../errors.js'
import { asReadonlySignal, createSignal } from '../../../foundation/reactivity/signal.js'
import type { Clock } from '../../../foundation/utils/clock.js'
import { deepFreezeSnapshot } from '../../../foundation/utils/deepFreezeSnapshot.js'
import { generateUUID } from '../../../foundation/utils/uuid.js'
import type {
  AlertChannel,
  AlertDraft,
  AlertFrequency,
  AlertRule,
  AlertRuleId,
  AlertService,
  AlertStore,
  AlertTrigger,
  AlertTriggerDraft,
} from '../types.js'
import { alertStatus } from './alertStatus.js'

interface AlertServiceDependencies {
  readonly hub: CalculationHub
  readonly definitions: DefinitionRegistry
  readonly store: AlertStore
  readonly acquireBars: (symbol: SymbolSpec) => () => void
  /** 时间来源；频率、冷却与过期判断共用。 */
  readonly clock: Clock
  /** 持久化与投递失败的唯一出口。 */
  readonly onError: (error: unknown) => void
}

interface RuleEvaluation {
  revision: number
  pendingClose?: ScriptAlertEvent
}

/** 最近一次触发的运行态；只存在内存，启动时从触发记录恢复。 */
interface LastTrigger {
  readonly at: number
  readonly barTime?: number
}

/** 规则绑定与图表使用同一个序列选择。 */
function ruleSymbol(rule: AlertRule): SymbolSpec {
  return { instrument: rule.instrument, period: rule.period, adjust: rule.adjust }
}

function alertSeries(symbol: SymbolSpec) {
  return resolveBarsSelection(symbol, ORIGINAL_BAR_AGGREGATION)
}

function readScript(definitions: DefinitionRegistry, id: string) {
  const descriptor = definitions.getDescriptor(id)
  if (descriptor?.kind !== 'alert') return undefined
  return { id: descriptor.name, frequency: descriptor.frequency, defaults: descriptor.defaultInputs }
}

function validateDraft(draft: AlertDraft): void {
  alertSeries({ instrument: draft.instrument, period: draft.period, adjust: draft.adjust })
  if (
    !draft.name.trim() ||
    !draft.message ||
    !draft.channels.length ||
    draft.channels.some((channel) => channel !== 'in-app' && channel !== 'sound')
  ) {
    throw new KLineChartError(
      ALERT_ERROR_CODES.INVALID_CONDITION,
      'Alert requires a name, message and valid delivery channels',
    )
  }
  if (draft.cooldownMs !== undefined && (!Number.isFinite(draft.cooldownMs) || draft.cooldownMs < 0)) {
    throw new KLineChartError(
      ALERT_ERROR_CODES.INVALID_POLICY,
      'Alert cooldownMs must be a non-negative finite number',
    )
  }
  if (draft.expiresAt !== undefined && !Number.isFinite(draft.expiresAt)) {
    throw new KLineChartError(ALERT_ERROR_CODES.INVALID_POLICY, 'Alert expiresAt must be a finite timestamp')
  }
}

/** 校验脚本存在并返回规范化引用。 */
function scriptDefinitionId(definitions: DefinitionRegistry, definitionId: string): string {
  const script = readScript(definitions, definitionId)
  if (!script) {
    throw new KLineChartError(
      ALERT_ERROR_CODES.INVALID_CONDITION,
      `Alert requires a registered alert script: ${definitionId}`,
    )
  }
  return script.id
}

function isScalar(value: unknown): value is number | string | boolean {
  return (
    typeof value === 'string' ||
    typeof value === 'boolean' ||
    (typeof value === 'number' && Number.isFinite(value))
  )
}

function calculationInputs(
  defaults: Readonly<Record<string, unknown>> | undefined,
  overrides: CalculationInputs,
): CalculationInputs {
  const inputs: Record<string, number | string | boolean> = {}
  for (const [key, value] of Object.entries(defaults ?? {})) {
    if (isScalar(value)) {
      const override = overrides[key]
      inputs[key] = isScalar(override) && typeof override === typeof value ? override : value
    }
  }
  return inputs
}

function canEvaluate(
  rule: AlertRule,
  frequency: AlertFrequency,
  now: number,
  lastTriggeredAt: number | undefined,
  lastError: string | undefined,
): boolean {
  const status = alertStatus(rule, frequency, now, lastTriggeredAt, lastError)
  return status === 'active' || status === 'error'
}

/** 把脚本事件渲染成一条待追加的触发记录。 */
function makeTrigger(
  rule: AlertRule,
  event: ScriptAlertEvent,
  triggeredAt: number,
): AlertTriggerDraft {
  const tokens = new Map([
    ['ticker', rule.instrument.symbol],
    ['interval', rule.period],
    ['close', String(event.price)],
    ['time', String(event.barTime)],
    ['message', event.message],
  ])
  const message = rule.message.replace(
    /\{\{(\w+)\}\}/g,
    (token, name: string) => tokens.get(name) ?? token,
  )
  return {
    ruleId: rule.id,
    triggeredAt,
    barTime: event.barTime,
    ticker: rule.instrument.symbol,
    period: rule.period,
    price: event.price,
    message,
  }
}

export async function createAlertService(deps: AlertServiceDependencies): Promise<AlertService> {
  const { definitions, clock, onError: reportError } = deps
  const rules = new Map<AlertRuleId, AlertRule>(
    (await deps.store.rules.list()).map((rule) => [rule.id, rule]),
  )
  const history = await deps.store.triggers.list()
  const lastTriggered = new Map<AlertRuleId, LastTrigger>()
  // 记录从新到旧，首条即该规则的最近一次触发。
  for (const trigger of history) {
    if (!lastTriggered.has(trigger.ruleId)) {
      lastTriggered.set(trigger.ruleId, { at: trigger.triggeredAt, barTime: trigger.barTime })
    }
  }
  const errors = new Map<AlertRuleId, string>()
  const rulesSignal = createSignal<readonly AlertRule[]>(snapshotRules())
  const triggersSignal = createSignal<readonly AlertTrigger[]>(history)
  const evaluations = new Map<AlertRuleId, RuleEvaluation>()
  const leases = new Map<FeedKey, () => void>()
  const listeners = new Map<AlertChannel, Set<(trigger: AlertTrigger) => void>>()
  let routes = new Map<string, AlertRuleId[]>()
  let writes: Promise<void> = Promise.resolve()
  let disposed = false

  /** 规则快照合并运行时错误；错误不进入持久层。 */
  function snapshotRules(): readonly AlertRule[] {
    return Object.freeze(
      [...rules.values()].map((rule) => {
        const error = errors.get(rule.id)
        return error === undefined ? rule : Object.freeze({ ...rule, lastError: error })
      }),
    )
  }

  function publishRules(): void {
    rulesSignal.set(snapshotRules())
  }

  /** 串行执行持久化；失败统一交给宿主，不回退到内存状态。 */
  function enqueue(run: () => Promise<void>): void {
    if (disposed) return
    writes = writes.then(run).catch(reportError)
  }

  function updatePlan(): void {
    const symbols = new Map<FeedKey, SymbolSpec>()
    const requests = new Map<FeedKey, Map<string, CalculationRequest>>()
    routes = new Map()
    const now = clock.now()
    for (const rule of rules.values()) {
      if (!rule.enabled) continue
      const script = readScript(definitions, rule.definitionId)
      if (!script) continue
      if (!canEvaluate(rule, script.frequency, now, lastTriggered.get(rule.id)?.at, errors.get(rule.id))) {
        continue
      }
      const symbol = ruleSymbol(rule)
      const feed = seriesSelectionKey(alertSeries(symbol))
      const request = {
        definitionId: script.id,
        inputs: calculationInputs(script.defaults, rule.inputs),
      }
      const key = createLocalCalculationKey(request)
      const route = createCalculationKey(feed, key)
      let forFeed = requests.get(feed)
      if (!forFeed) {
        forFeed = new Map()
        requests.set(feed, forFeed)
        symbols.set(feed, symbol)
      }
      forFeed.set(key, { ...request, key })
      const ids = routes.get(route)
      if (ids) ids.push(rule.id)
      else routes.set(route, [rule.id])
    }
    client.setPlan([...requests].map(([feed, group]) => ({ feed, requests: [...group.values()] })))
    for (const [feed, release] of leases) {
      if (symbols.has(feed)) continue
      release()
      leases.delete(feed)
    }
    for (const [feed, symbol] of symbols) {
      if (leases.has(feed)) continue
      try {
        leases.set(feed, deps.acquireBars(symbol))
      } catch (error) {
        reportError(error)
      }
    }
  }

  function recordTriggers(
    ruleId: AlertRuleId,
    events: readonly ScriptAlertEvent[],
    frequency: AlertFrequency,
  ): void {
    const rule = rules.get(ruleId)
    if (!rule) return
    const timestamp = clock.now()
    const previous = lastTriggered.get(ruleId)
    const status = alertStatus(rule, frequency, timestamp, previous?.at, errors.get(ruleId))
    if (status === 'expired') updatePlan()
    if (status !== 'active' && status !== 'error') return

    const accepted: AlertTriggerDraft[] = []
    let cursor = previous
    for (const event of events) {
      if (cursor !== undefined && timestamp - cursor.at < (rule.cooldownMs ?? 0)) break
      if (
        (frequency === 'per-bar' || frequency === 'per-bar-close') &&
        cursor?.barTime === event.barTime
      ) {
        continue
      }
      accepted.push(makeTrigger(rule, event, timestamp))
      cursor = { at: timestamp, barTime: event.barTime }
      if (frequency === 'once') break
    }
    if (!accepted.length) return

    const finalCursor = cursor
    if (!finalCursor) return
    lastTriggered.set(ruleId, finalCursor)
    if (frequency === 'once') updatePlan()

    enqueue(async () => {
      for (const draft of accepted) {
        const { trigger, triggers } = await deps.store.triggers.append(draft)
        triggersSignal.set(triggers)
        for (const channel of rule.channels) {
          for (const listener of listeners.get(channel) ?? []) {
            try {
              listener(trigger)
            } catch (error) {
              reportError(error)
            }
          }
        }
      }
    })
  }

  function acceptResult(feed: FeedKey, result: CalculationResult): void {
    for (const ruleId of routes.get(createCalculationKey(feed, result.key)) ?? []) {
      const rule = rules.get(ruleId)
      if (!rule?.enabled) continue
      const script = readScript(definitions, rule.definitionId)
      if (!script) continue
      const evaluation = evaluations.get(ruleId) ?? { revision: 0 }
      if (result.dataRevision <= evaluation.revision) continue
      evaluation.revision = result.dataRevision
      evaluations.set(ruleId, evaluation)
      if (result.error) {
        const message = result.error.message
        if (errors.get(ruleId) !== message) {
          errors.set(ruleId, message)
          publishRules()
        }
        continue
      }
      if (script.frequency !== 'per-bar-close') {
        evaluation.pendingClose = undefined
        recordTriggers(ruleId, result.alerts, script.frequency)
        continue
      }
      const event = result.alerts.at(-1)
      if (event) evaluation.pendingClose = event
      const pending = evaluation.pendingClose
      const closed = result.closedBarTime
      if (pending && closed !== undefined && pending.barTime <= closed) evaluation.pendingClose = undefined
      recordTriggers(ruleId, pending && pending.barTime === closed ? [pending] : [], script.frequency)
    }
  }

  function requireRule(id: AlertRuleId): AlertRule {
    const rule = rules.get(id)
    if (!rule) throw new KLineChartError(ALERT_ERROR_CODES.NOT_FOUND, `Unknown alert: ${id}`)
    return rule
  }

  /** 写入内存并通知 UI；持久化排进串行队列。 */
  function saveRule(rule: AlertRule): AlertRule {
    const channels = [...new Set(rule.channels)]
    const snapshot = deepFreezeSnapshot({ ...rule, channels })
    rules.set(snapshot.id, snapshot)
    evaluations.set(snapshot.id, {
      revision: deps.hub.readDataRevision(seriesSelectionKey(alertSeries(ruleSymbol(snapshot)))) ?? 0,
    })
    updatePlan()
    publishRules()
    enqueue(() => deps.store.rules.put(snapshot))
    return snapshot
  }

  const client = deps.hub.createClient('alerts', { onResult: acceptResult, onError: reportError })
  const unsubscribeCatalog = definitions.revision.subscribe(updatePlan)
  updatePlan()

  return {
    rules: asReadonlySignal(rulesSignal),
    triggers: asReadonlySignal(triggersSignal),
    create(draft) {
      validateDraft(draft)
      return saveRule({
        ...draft,
        id: generateUUID(),
        definitionId: scriptDefinitionId(definitions, draft.definitionId),
        channels: [...new Set(draft.channels)],
        enabled: draft.enabled ?? true,
        createdAt: clock.now(),
      })
    },
    update(id, patch) {
      const rule = requireRule(id)
      const next: AlertRule = {
        ...rule,
        name: patch.name ?? rule.name,
        definitionId:
          patch.definitionId === undefined
            ? rule.definitionId
            : scriptDefinitionId(definitions, patch.definitionId),
        inputs: patch.inputs ?? rule.inputs,
        instrument: patch.instrument ?? rule.instrument,
        period: patch.period ?? rule.period,
        adjust: patch.adjust ?? rule.adjust,
        cooldownMs: patch.cooldownMs ?? rule.cooldownMs,
        expiresAt: patch.expiresAt ?? rule.expiresAt,
        message: patch.message ?? rule.message,
        channels: patch.channels ?? rule.channels,
        enabled: patch.enabled ?? rule.enabled,
      }
      validateDraft(next)
      // 换绑品种后旧的 bar 去重不再适用；最近触发时间仍用于冷却与 once 终态。
      const sameFeed =
        seriesSelectionKey(alertSeries(ruleSymbol(next))) ===
        seriesSelectionKey(alertSeries(ruleSymbol(rule)))
      if (!sameFeed) {
        const previous = lastTriggered.get(id)
        if (previous) lastTriggered.set(id, { at: previous.at })
      }
      return saveRule(next)
    },
    remove(id) {
      requireRule(id)
      rules.delete(id)
      errors.delete(id)
      evaluations.delete(id)
      lastTriggered.delete(id)
      updatePlan()
      publishRules()
      enqueue(() => deps.store.rules.remove(id))
    },
    get(id) {
      return snapshotRules().find((rule) => rule.id === id) ?? null
    },
    list({ symbol, status } = {}) {
      const feed = symbol && seriesSelectionKey(alertSeries(symbol))
      const timestamp = clock.now()
      return snapshotRules().filter((rule) => {
        if (feed && seriesSelectionKey(alertSeries(ruleSymbol(rule))) !== feed) return false
        if (status === undefined) return true
        return (
          alertStatus(
            rule,
            readScript(definitions, rule.definitionId)?.frequency,
            timestamp,
            lastTriggered.get(rule.id)?.at,
            rule.lastError,
          ) === status
        )
      })
    },
    setEnabled(id, enabled) {
      const rule = requireRule(id)
      if (rule.enabled === enabled) return rule
      if (enabled) errors.delete(id)
      return saveRule({ ...rule, enabled })
    },
    clearHistory(ruleId) {
      enqueue(async () => {
        triggersSignal.set(await deps.store.triggers.clear(ruleId))
      })
    },
    subscribeNotifications(channel, listener) {
      const subscribers = listeners.get(channel) ?? new Set()
      listeners.set(channel, subscribers)
      subscribers.add(listener)
      return () => subscribers.delete(listener)
    },
    async dispose() {
      if (disposed) return
      disposed = true
      unsubscribeCatalog()
      client.dispose()
      for (const release of leases.values()) release()
      leases.clear()
      await writes
      listeners.clear()
      await deps.store.dispose()
    },
  }
}
