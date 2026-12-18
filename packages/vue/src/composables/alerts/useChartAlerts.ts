/** 图表警报的坐标投影、预览和规则编辑。 */
import {
  formatLegendPrice,
  priceAxisId,
  type RenderContext,
  type SymbolSpec,
} from '@363045841yyt/klinechart-core'
import {
  type AlertDraft,
  type AlertLine,
  type AlertRuleId,
  type AlertService,
  type ChartController,
  createAlertCatalog,
  type DefinitionRegistry,
  PRICE_ALERT_ID,
} from '@363045841yyt/klinechart-core/controllers'
import { isKLineAdjustment, supportedBarPeriods } from '@363045841yyt/klinechart-core/market-data'
import { useToast } from '@vue-src/composables/toast/useToast.js'
import { coreSignalToVueRef, useSignalSource } from '@vue-src/utils/signalBridge.js'
import { computed, onScopeDispose, type Ref, shallowRef, watch } from 'vue'
import { useControllerSignal } from '../chart/useControllerSignal.js'
import { useAlertEditor } from './useAlertEditor.js'
import type { AlertPreviewBar, PriceAlertTarget } from './usePriceAlertForm.js'

const LAYER_ID = 'alert-lines'

/** DOM 图层只接收已完成坐标投影的行；key 由规则与列共同确定。 */
export interface ChartAlertLine {
  readonly key: string
  readonly ruleId: AlertRuleId
  readonly priceText: string
  readonly condition: string
  readonly top: number
  readonly draggable: boolean
  readonly editable: boolean
}

interface AlertDrag {
  readonly line: AlertLine
  readonly binding: NonNullable<AlertLine['alertInput']>
  readonly anchorY: number
  readonly overlay: HTMLElement
  readonly minTick: number
  readonly maxTick: number
  deltaY: number
  value: number
}

/** 通道两条线共享规则 ID，以绘图列区分拖动目标。 */
function lineKey(line: AlertLine): string {
  return `${line.ruleId}:${line.plotId}`
}

/** 消除步长乘法引入的尾数，保持通道边界比较精确。 */
function stepValue(tick: number, step: number): number {
  return Number((tick * step).toPrecision(15))
}

/** 返回满足边界的第一档步长，direction 指向允许值域。 */
function boundaryTick(
  bound: number | undefined,
  step: number,
  direction: 1 | -1,
  exclusive = false,
): number {
  if (bound === undefined) return -direction * Infinity
  const tick = Math.round(bound / step)
  const distance = direction * (stepValue(tick, step) - bound)
  return distance < 0 || (exclusive && distance === 0) ? tick + direction : tick
}

/** 将参数值和价格投影到同一条参考线。 */
function previewPrice(drag: AlertDrag): number {
  return drag.binding.basePrice + drag.binding.pricePerUnit * drag.value
}

/** 图表警报：参考线投影、拖动、新建与关闭。 */
export function useChartAlerts(
  controller: Readonly<
    Ref<Pick<ChartController, 'useRenderer' | 'removeRenderer' | 'pricePaneId'> | null>
  >,
  primary: () => SymbolSpec | undefined,
  alerts: () => AlertService | null,
  definitions: DefinitionRegistry,
  sample: () => AlertPreviewBar | undefined,
) {
  const toast = useToast()
  // 价格警报跟随主价格序列所在 Pane；轴身份由 Pane 当前轴列表显式解析。
  const pricePaneId = useControllerSignal(
    controller,
    (chart) => chart.pricePaneId,
    () => '',
  )
  const scripts = coreSignalToVueRef(createAlertCatalog(definitions))
  const lines = useSignalSource(
    () => alerts()?.lines,
    (value) => value,
    () => [],
  )
  const rules = useSignalSource(
    () => alerts()?.rules,
    (value) => value,
    () => [],
  )
  const { canEdit, ...editor } = useAlertEditor(alerts, rules, scripts, (message) => {
    if (message) toast.show({ message, tone: 'danger' })
  })
  const dialog = shallowRef<{
    alerts: AlertService
    script: (typeof scripts.value)[number]
    target: PriceAlertTarget
    sample?: AlertPreviewBar
  } | null>(null)
  const projected = shallowRef<readonly ChartAlertLine[]>([])
  let pending:
    | { ruleId: AlertRuleId; calculationKey: string; lines: readonly AlertLine[] }
    | undefined
  let drag: AlertDrag | undefined
  let pane: RenderContext['pane'] | undefined
  let alertAxis: RenderContext['pane']['axes'][number]['yAxis'] | null = null
  let dragFrame: number | undefined

  /** 参考线只属于当前品种与复权；周期可以不同。 */
  const visibleLines = computed(() => {
    const spec = primary()
    if (!spec) return []
    return lines.value.filter(
      (line) =>
        line.instrument.id === spec.instrument.id &&
        line.instrument.source === spec.instrument.source &&
        line.adjust === spec.adjust,
    )
  })
  const chartScope = computed(() => {
    const spec = primary()
    return (
      spec && JSON.stringify([spec.instrument.source, spec.instrument.id, spec.adjust, spec.period])
    )
  })

  /** 帧内按价格轴把参考价换算成主图 Y；轴外的线不渲染，避免投影溢出。 */
  function project(): void {
    if (!pane || !alertAxis) return
    if (pending && alerts()?.pendingLineKey(pending.ruleId) !== pending.calculationKey)
      pending = undefined
    const axis = alertAxis
    const source = pending ? [...visibleLines.value, ...pending.lines] : visibleLines.value
    if (source.length === 0 && projected.value.length === 0) return
    const next: ChartAlertLine[] = []
    const draggedKey = drag && lineKey(drag.line)
    for (const line of source) {
      const key = lineKey(line)
      const price = drag && key === draggedKey ? previewPrice(drag) : line.price
      const y = axis.priceToY(price)
      if (!(y >= 0 && y <= pane.height)) continue
      next.push({
        key,
        ruleId: line.ruleId,
        priceText: formatLegendPrice(price),
        condition: line.condition,
        top: pane.top + y,
        draggable: Boolean(line.alertInput) && !pending && (!drag || key === draggedKey),
        editable: canEdit(line.ruleId),
      })
    }
    const previous = projected.value
    if (
      next.length === previous.length &&
      next.every((line, index) => {
        const old = previous[index]!
        return (
          line.key === old.key &&
          line.priceText === old.priceText &&
          line.condition === old.condition &&
          line.top === old.top &&
          line.draggable === old.draggable &&
          line.editable === old.editable
        )
      })
    )
      return
    projected.value = next
  }

  /** 取消排队的帧并释放临时参数。 */
  function clearDrag(): void {
    if (dragFrame !== undefined) cancelAnimationFrame(dragFrame)
    dragFrame = undefined
    drag = undefined
  }

  /** 读取脚本参数约束和抓取偏移，通道严格保持下沿低于上沿。 */
  function beginDrag(key: string, overlay: HTMLElement): void {
    if (drag || pending || !pane || !alertAxis) return
    const line = visibleLines.value.find((item) => lineKey(item) === key)
    const binding = line?.alertInput
    if (!line || !binding) return
    const { value, step, min, max } = binding
    const minTick = Math.max(
      boundaryTick(min, step, 1),
      boundaryTick(binding.minExclusive, step, 1, true),
    )
    const maxTick = Math.min(
      boundaryTick(max, step, -1),
      boundaryTick(binding.maxExclusive, step, -1, true),
    )
    if (minTick > maxTick) return
    drag = {
      line,
      binding,
      overlay,
      value,
      minTick,
      maxTick,
      deltaY: 0,
      anchorY: overlay.getBoundingClientRect().top + pane.top + alertAxis.priceToY(line.price),
    }
    project()
  }

  /** 从最新指针坐标反算参数，并对齐到脚本声明的步长。 */
  function updateDragValue(current: AlertDrag): void {
    if (!pane || !alertAxis) return
    if (current.deltaY === 0) {
      current.value = current.binding.value
      return
    }
    const { basePrice, pricePerUnit, step } = current.binding
    const y =
      current.anchorY + current.deltaY - current.overlay.getBoundingClientRect().top - pane.top
    const price = alertAxis.yToPrice(y)
    const tick = Math.round((price - basePrice) / pricePerUnit / step)
    const value = stepValue(Math.min(current.maxTick, Math.max(current.minTick, tick)), step)
    if (Number.isFinite(value)) current.value = value
  }

  /** 每个动画帧最多刷新一次警报 DOM 投影。 */
  function moveDrag(deltaY: number): void {
    const current = drag
    if (!current) return
    current.deltaY = deltaY
    dragFrame ??= requestAnimationFrame(() => {
      dragFrame = undefined
      updateDragValue(current)
      project()
    })
  }

  /** 只有同一条线、同一个计算任务仍可见，才可提交手势。 */
  function isCurrent(line: AlertLine): boolean {
    return visibleLines.value.some(
      (item) => lineKey(item) === lineKey(line) && item.calculationKey === line.calculationKey,
    )
  }

  /** 使用松手坐标提交一次参数更新，取消手势时直接清理预览。 */
  function endDrag(deltaY?: number): void {
    const current = drag
    if (!current) return
    clearDrag()
    const service = alerts()
    const { ruleId } = current.line
    const rule = service?.get(ruleId)
    if (deltaY !== undefined && service && rule && isCurrent(current.line)) {
      current.deltaY = deltaY
      updateDragValue(current)
      if (current.value !== current.binding.value) {
        try {
          const retained = visibleLines.value.filter((line) => line.ruleId === ruleId)
          service.update(ruleId, {
            inputs: { ...rule.inputs, [current.binding.input]: current.value },
          })
          const calculationKey = service.pendingLineKey(ruleId)
          if (calculationKey !== undefined) {
            const lines = retained.map((line) =>
              line.plotId === current.line.plotId
                ? { ...line, price: previewPrice(current) }
                : line,
            )
            pending = { ruleId, calculationKey, lines }
          }
        } catch (cause) {
          toast.show({
            message: cause instanceof Error ? cause.message : String(cause),
            tone: 'danger',
          })
        }
      }
    }
    project()
  }

  watch(
    [controller, alerts, pricePaneId],
    ([chart, service, paneId], _, onCleanup) => {
      if (!chart || !service || !paneId) return
      chart.useRenderer({
        id: LAYER_ID,
        role: 'overlay',
        pane: paneId,
        z: 0,
        visible: true,
        paint: (context) => {
          pane = context.pane
          alertAxis = context.pane.axis(priceAxisId(context.pane.id))
          project()
        },
        dispose: () => {
          pane = undefined
          alertAxis = null
          projected.value = []
        },
      })
      onCleanup(() => chart.removeRenderer(LAYER_ID))
    },
    { flush: 'post', immediate: true },
  )
  watch(
    [controller, chartScope, alerts],
    () => {
      clearDrag()
      pending = undefined
      pane = undefined
      alertAxis = null
      projected.value = []
    },
    { flush: 'sync' },
  )
  watch(
    [visibleLines, rules, scripts],
    () => {
      if (drag && !isCurrent(drag.line)) clearDrag()
      project()
    },
    { flush: 'post' },
  )
  onScopeDispose(clearDrag)

  /** 只有已绑定支持周期的主品种且内置脚本已注册时提供创建上下文。 */
  const creationContext = computed(() => {
    const spec = primary()
    const service = alerts()
    const script = scripts.value.find(({ id }) => id === PRICE_ALERT_ID)
    if (
      !spec?.period ||
      !spec.adjust ||
      !service ||
      !script ||
      !supportedBarPeriods(
        { instrument: spec.instrument.capabilities },
        isKLineAdjustment(spec.adjust) ? spec.adjust : undefined,
      ).includes(spec.period)
    )
      return null
    return {
      alerts: service,
      script,
      spec: { instrument: spec.instrument, period: spec.period, adjust: spec.adjust },
    }
  })

  /** 打开时固定品种、周期、复权和价格。 */
  function create(priceText: string): void {
    const context = creationContext.value
    if (!context) return
    const { alerts, script, spec } = context
    const last = sample()
    dialog.value = {
      alerts,
      script,
      target: { mode: 'create', spec, priceText },
      ...(last === undefined ? {} : { sample: last }),
    }
  }

  /** 关闭警报：只停用规则，规则本身与历史仍留在警报面板。 */
  function disable(ruleId: AlertRuleId): void {
    try {
      alerts()?.setEnabled(ruleId, false)
    } catch (cause) {
      toast.show({
        message: cause instanceof Error ? cause.message : String(cause),
        tone: 'danger',
      })
    }
  }

  return {
    dialog,
    projected,
    canCreate: () => creationContext.value !== null,
    create,
    disable,
    beginDrag,
    moveDrag,
    endDrag,
    ...editor,
  }
}
