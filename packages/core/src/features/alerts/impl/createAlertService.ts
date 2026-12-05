/**
 * 警报服务：消费计算中枢的结果，负责频率、冷却、过期、触发记录与投递。
 *
 * 规则只声明脚本、品种、参数与投递策略；触发条件完全由脚本定义。
 * 规则与触发记录分别持久化；触发只追加一条，运行态（最近触发、执行失败）
 * 只存在内存，启动时从触发记录重建。
 */
import type { SymbolSpec } from '@/data/symbolSpec.js'
import { isScriptAlertFrequency, PlotKind, plotPointAt } from '@363045841yyt/klinechart-plot-contracts'
import { isIndicatorSeries } from '@/engine/plots/impl/readPlotState.js'
import type { BarAggregation } from '@/data/provider/types.js'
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
import { asReadonlySignal, batch, createSignal } from '@/foundation/reactivity/signal.js'
import type { Clock } from '../../../foundation/utils/clock.js'
import { deepFreezeSnapshot } from '../../../foundation/utils/deepFreezeSnapshot.js'
import { generateUUID } from '../../../foundation/utils/uuid.js'
import {
  PRICE_ALERT_ID,
  type AlertChannel,
  type AlertDraft,
  type AlertFrequency,
  type AlertLine,
  type AlertRule,
  type AlertRuleId,
  type AlertService,
  type AlertStore,
  type AlertTrigger,
  type AlertTriggerDraft,
} from '../types.js'
import { alertStatus } from './alertStatus.js'
import { createAlertTemplateValues, renderAlertTemplate } from '../template.js'

interface AlertServiceDependencies {
  readonly hub: CalculationHub
  readonly definitions: DefinitionRegistry
  readonly store: AlertStore
  readonly acquireBars: (symbol: SymbolSpec, aggregation: BarAggregation) => () => void
  /** 序列口径由调用方按数据源声明解析：警报与图表必须共用同一份 K 线边界。 */
  readonly aggregation: (symbol: SymbolSpec) => BarAggregation
  /** 时间来源；频率、冷却与过期判断共用。 */
  readonly clock: Clock
  /** 持久化与投递失败的唯一出口。 */
  readonly onError: (error: unknown) => void
}

/** 同一计算可被多条实例使用，行情与任务键也用于读取已提交的参考价。 */
interface AlertRoute {
  readonly feed: FeedKey
  readonly inputs: CalculationInputs
  readonly ids: AlertRuleId[]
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

/** 解析聚合口径：警报与图表必须共用同一份 K 线边界。 */
type AggregationResolver = (symbol: SymbolSpec) => BarAggregation

function alertSeries(symbol: SymbolSpec, aggregation: AggregationResolver) {
  return resolveBarsSelection(symbol, aggregation(symbol))
}

function readScript(definitions: DefinitionRegistry, id: string) {
  const descriptor = definitions.getDescriptor(id)
  return descriptor?.kind === 'alert' ? descriptor : undefined
}

function validateDraft(draft: AlertDraft, aggregation: AggregationResolver): void {
  if (draft.editorKind !== 'script' &&
    (draft.editorKind !== 'price-alert' || draft.definitionId !== PRICE_ALERT_ID)) {
    throw new KLineChartError(ALERT_ERROR_CODES.INVALID_CONDITION, 'Invalid alert editor and script combination')
  }
  alertSeries({ instrument: draft.instrument, period: draft.period, adjust: draft.adjust }, aggregation)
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
  if (draft.frequency !== undefined && !isScriptAlertFrequency(draft.frequency)) {
    throw new KLineChartError(ALERT_ERROR_CODES.INVALID_POLICY, 'Invalid alert frequency')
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
  return script.name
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

/** 把脚本事件按规则的模板渲染成一条待追加的触发记录。 */
function makeTrigger(
  rule: AlertRule,
  event: ScriptAlertEvent,
  triggeredAt: number,
): AlertTriggerDraft {
  const message = renderAlertTemplate(
    rule.message,
    createAlertTemplateValues({
      ticker: rule.instrument.symbol,
      exchange: rule.instrument.exchange,
      interval: rule.period,
      name: rule.name,
      message: event.message,
      bar: {
        open: event.open,
        high: event.high,
        low: event.low,
        close: event.price,
        volume: event.volume,
      },
      barTime: event.barTime,
      firedAt: triggeredAt,
      ...(event.condition === undefined ? {} : { condition: event.condition }),
      ...(event.level === undefined ? {} : { level: event.level }),
    }),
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
  const linesSignal = createSignal<readonly AlertLine[]>([])
  /** 已提交结果按「整批修订号」记录：一条结果自己的修订号可能比同批其他结果新。 */
  const committed = new Map<string, { result: CalculationResult; revision: number }>()
  const evaluatedRevisions = new Map<AlertRuleId, number>()
  const leases = new Map<FeedKey, () => void>()
  const listeners = new Map<AlertChannel, Set<(trigger: AlertTrigger) => void>>()
  let routes = new Map<string, AlertRoute>()
  let expiryTimer: ReturnType<typeof setTimeout> | undefined
  let writes: Promise<void> = Promise.resolve()
  let disposed = false

  /** 读取规则及运行时错误。 */
  function snapshotRule(rule: AlertRule): AlertRule {
    const error = errors.get(rule.id)
    return error === undefined ? rule : Object.freeze({ ...rule, lastError: error })
  }

  /** 列表信号持有完整规则快照。 */
  function snapshotRules(): readonly AlertRule[] {
    return Object.freeze([...rules.values()].map(snapshotRule))
  }

  function publishRules(): void {
    rulesSignal.set(snapshotRules())
  }

  /** 从计算中枢读取末根目标价，规则状态决定参考线是否存在。 */
  function publishLines(): void {
    const now = clock.now()
    const lines: AlertLine[] = []
    for (const [calculationKey, route] of routes) {
      const result = committed.get(calculationKey)?.result
      if (!result || result.error || !isIndicatorSeries(result.series)) continue
      const references = new Map(
        result.alertReferences.map((reference) => [reference.plot, reference]),
      )
      for (const id of route.ids) {
        const rule = requireRule(id)
        const script = readScript(definitions, rule.definitionId)
        if (alertStatus(rule, script?.frequency, now, lastTriggered.get(id)?.at, errors.get(id)) !== 'active') {
          continue
        }
        for (const plot of result.series.plots) {
          if (plot.kind !== PlotKind.Line || !plot.visible) continue
          const point = plotPointAt(plot, result.timestamps.length - 1)
          if (point === undefined) continue
          const binding = references.get(plot.id)
          const value = binding && route.inputs[binding.input]
          const field = binding && script?.inputDefs?.[binding.input]
          const step = field?.step
          const alertInput = binding && typeof value === 'number' && field && step !== undefined &&
            Number.isFinite(step) && step > 0
            ? { ...binding, value, step, min: field.min, max: field.max }
            : undefined
          lines.push({
            ruleId: id,
            calculationKey,
            plotId: plot.id,
            instrument: { id: rule.instrument.id, source: rule.instrument.source },
            adjust: rule.adjust,
            price: point.value,
            condition: plot.label === plot.id ? '' : plot.label,
            ...(alertInput === undefined ? {} : { alertInput }),
          })
        }
      }
    }
    linesSignal.set(Object.freeze(lines))
  }

  /** 串行执行持久化；失败统一交给宿主，不回退到内存状态。 */
  function enqueue(run: () => Promise<void>): void {
    if (disposed) return
    writes = writes.then(run).catch(reportError)
  }

  function updatePlan(): void {
    const symbols = new Map<
      FeedKey,
      { readonly symbol: SymbolSpec; readonly aggregation: BarAggregation }
    >()
    const requests = new Map<FeedKey, Map<string, CalculationRequest>>()
    routes = new Map()
    const now = clock.now()
    let nextExpiry = Number.POSITIVE_INFINITY
    for (const rule of rules.values()) {
      if (!rule.enabled) continue
      const script = readScript(definitions, rule.definitionId)
      if (!script) continue
      if (!canEvaluate(rule, script.frequency, now, lastTriggered.get(rule.id)?.at, errors.get(rule.id))) {
        continue
      }
      const symbol = ruleSymbol(rule)
      // 同一份口径同时决定序列身份与取数，避免两次解析之间状态变化导致错位。
      const aggregation = deps.aggregation(symbol)
      const feed = seriesSelectionKey(alertSeries(symbol, () => aggregation))
      const request: Omit<CalculationRequest, 'key'> = {
        definitionId: script.name,
        inputs: calculationInputs(script.defaultInputs, rule.inputs),
        ...((rule.frequency ?? script.frequency) === 'per-bar-close' ? { closeOnly: true } : {}),
      }
      if (rule.expiresAt !== undefined) nextExpiry = Math.min(nextExpiry, rule.expiresAt)
      const key = createLocalCalculationKey(request)
      const route = createCalculationKey(feed, key)
      let forFeed = requests.get(feed)
      if (!forFeed) {
        forFeed = new Map()
        requests.set(feed, forFeed)
        symbols.set(feed, { symbol, aggregation })
      }
      forFeed.set(key, { ...request, key })
      const existing = routes.get(route)
      if (existing) existing.ids.push(rule.id)
      else routes.set(route, { feed, inputs: request.inputs, ids: [rule.id] })
    }
    for (const key of committed.keys()) if (!routes.has(key)) committed.delete(key)
    client.setPlan([...requests].map(([feed, group]) => ({ feed, requests: [...group.values()] })))
    for (const [feed, release] of leases) {
      if (symbols.has(feed)) continue
      release()
      leases.delete(feed)
    }
    for (const [feed, { symbol, aggregation }] of symbols) {
      if (leases.has(feed)) continue
      try {
        leases.set(feed, deps.acquireBars(symbol, aggregation))
      } catch (error) {
        reportError(error)
      }
    }
    clearTimeout(expiryTimer)
    expiryTimer = Number.isFinite(nextExpiry)
      ? setTimeout(updatePlan, Math.min(2_147_483_647, nextExpiry - now))
      : undefined
    publishLines()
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
        cursor?.barTime !== undefined && event.barTime <= cursor.barTime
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
    const completed = frequency === 'once' ? Object.freeze({ ...rule, completedAt: finalCursor.at }) : undefined
    if (completed) rules.set(ruleId, completed)

    enqueue(async () => {
      for (const draft of accepted) {
        const { trigger, triggers } = await deps.store.triggers.append(draft, completed)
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
    if (completed) {
      updatePlan()
      publishRules()
    }
  }

  function acceptResult(feed: FeedKey, result: CalculationResult): void {
    const route = routes.get(createCalculationKey(feed, result.key))
    if (!route) return
    for (const ruleId of route.ids) {
      const rule = rules.get(ruleId)
      if (!rule?.enabled) continue
      const script = readScript(definitions, rule.definitionId)
      if (!script) continue
      const previousRevision = evaluatedRevisions.get(ruleId) ?? 0
      if (result.dataRevision <= previousRevision) continue
      evaluatedRevisions.set(ruleId, result.dataRevision)
      if (result.error) {
        const message = result.error.message
        if (errors.get(ruleId) !== message) {
          errors.set(ruleId, message)
          publishRules()
        }
        continue
      }
      if (errors.delete(ruleId)) publishRules()
      const frequency = rule.frequency ?? script.frequency
      if (frequency !== 'per-bar-close' || result.realtime?.closed) {
        recordTriggers(ruleId, result.alerts, frequency)
      }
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
    evaluatedRevisions.set(
      snapshot.id,
      deps.hub.readDataRevision(seriesSelectionKey(alertSeries(ruleSymbol(snapshot), deps.aggregation))) ?? 0,
    )
    enqueue(() => deps.store.rules.put(snapshot))
    batch(() => {
      updatePlan()
      publishRules()
    })
    return snapshot
  }

  const client = deps.hub.createClient('alerts', {
    onResult: acceptResult,
    onCommit({ feed, dataRevision, results }) {
      for (const [key, result] of results) {
        committed.set(createCalculationKey(feed, key), { result, revision: dataRevision })
      }
      publishLines()
    },
    onError: reportError,
  })
  const unsubscribeCatalog = definitions.revision.subscribe(() => {
    const change = definitions.commits.peek()
    const updated = new Set(change?.updated.map((definition) => definition.name))
    for (const [key, item] of committed) if (updated.has(item.result.definitionId)) committed.delete(key)
    updatePlan()
  })
  updatePlan()

  return {
    rules: asReadonlySignal(rulesSignal),
    triggers: asReadonlySignal(triggersSignal),
    lines: asReadonlySignal(linesSignal),
    create(draft) {
      const definitionId = scriptDefinitionId(definitions, draft.definitionId)
      validateDraft({ ...draft, definitionId }, deps.aggregation)
      return saveRule({
        ...draft,
        id: generateUUID(),
        definitionId,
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
        expiresAt: patch.expiresAt === null ? undefined : patch.expiresAt ?? rule.expiresAt,
        message: patch.message ?? rule.message,
        channels: patch.channels ?? rule.channels,
        enabled: patch.enabled ?? rule.enabled,
        frequency: patch.frequency ?? rule.frequency,
      }
      validateDraft(next, deps.aggregation)
      // 换绑品种后旧的 bar 去重不再适用；最近触发时间仍用于冷却与 once 终态。
      const sameFeed =
        seriesSelectionKey(alertSeries(ruleSymbol(next), deps.aggregation)) ===
        seriesSelectionKey(alertSeries(ruleSymbol(rule), deps.aggregation))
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
      evaluatedRevisions.delete(id)
      lastTriggered.delete(id)
      enqueue(() => deps.store.rules.remove(id))
      updatePlan()
      publishRules()
    },
    get(id) {
      const rule = rules.get(id)
      return rule ? snapshotRule(rule) : null
    },
    pendingLineKey(id) {
      for (const [key, route] of routes) {
        const revision = deps.hub.readDataRevision(route.feed)
        if (revision === undefined || !route.ids.includes(id)) continue
        // 待定判据是「已提交的整批结果还没跟上当前行情」：允许落后一版提交后，
        // 只存在一条旧结果不代表已经画出最新值。
        if ((committed.get(key)?.revision ?? -1) < revision) return key
      }
      return undefined
    },
    list({ symbol, status } = {}) {
      const feed = symbol && seriesSelectionKey(alertSeries(symbol, deps.aggregation))
      const timestamp = clock.now()
      return snapshotRules().filter((rule) => {
        if (feed && seriesSelectionKey(alertSeries(ruleSymbol(rule), deps.aggregation)) !== feed) return false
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
      clearTimeout(expiryTimer)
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
