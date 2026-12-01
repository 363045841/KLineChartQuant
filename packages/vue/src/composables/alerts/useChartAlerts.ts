/** 图表警报接线：警报服务持有规则、参考价与启停状态，本模块只做坐标投影与规则 ID 转发。 */
import { formatLegendPrice, type RenderContext, type SymbolSpec } from '@363045841yyt/klinechart-core'
import {
  type AlertDraft,
  type AlertLine,
  type AlertRuleId,
  type AlertService,
  type ChartController,
  createAlertCatalog,
  type DefinitionRegistry,
  MAIN_PANE_ID,
} from '@363045841yyt/klinechart-core/controllers'
import { useToast } from '@vue-src/composables/toast/useToast.js'
import { coreSignalToVueRef, useSignalSource } from '@vue-src/utils/signalBridge.js'
import { computed, type Ref, shallowRef, watch } from 'vue'
import { PRICE_ALERT_ID } from './usePriceAlertForm.js'

const LAYER_ID = 'alert-lines'

/** DOM 图层只接收已完成坐标投影的行；key 由规则与列共同确定。 */
export interface ChartAlertLine {
  readonly key: string
  readonly ruleId: AlertRuleId
  readonly priceText: string
  readonly condition: string
  readonly top: number
}

/** 图表警报：参考线投影、新建入口与关闭动作。 */
export function useChartAlerts(
  controller: Readonly<Ref<ChartController | null>>,
  primary: () => SymbolSpec | undefined,
  alerts: () => AlertService | null,
  definitions: DefinitionRegistry,
) {
  const toast = useToast()
  const scripts = coreSignalToVueRef(createAlertCatalog(definitions))
  const script = computed(() => scripts.value.find((definition) => definition.id === PRICE_ALERT_ID))
  const lines = useSignalSource(() => alerts()?.lines, (value) => value, () => [])
  const dialog = shallowRef<{
    alerts: AlertService
    script: NonNullable<typeof script.value>
    spec: Pick<AlertDraft, 'instrument' | 'period' | 'adjust'>
    priceText: string
  } | null>(null)
  const projected = shallowRef<readonly ChartAlertLine[]>([])

  /** 参考线只属于当前品种与复权；周期可以不同。 */
  const visibleLines = computed(() => {
    const spec = primary()
    if (!spec) return []
    return lines.value.filter((line) => (
      line.instrument.id === spec.instrument.id &&
      line.instrument.source === spec.instrument.source &&
      line.adjust === spec.adjust
    ))
  })
  const hasLines = computed(() => visibleLines.value.length > 0)

  /** 帧内按价格轴把参考价换算成主图 Y；轴外的线不渲染，避免投影溢出。 */
  function project(context: RenderContext, source: readonly AlertLine[]): void {
    const next: ChartAlertLine[] = []
    for (const line of source) {
      const y = context.pane.yAxis.priceToY(line.price)
      if (!(y >= 0 && y <= context.pane.height)) continue
      next.push({
        key: `${line.ruleId}:${line.plotId}`,
        ruleId: line.ruleId,
        priceText: formatLegendPrice(line.price),
        condition: line.condition,
        top: context.pane.top + y,
      })
    }
    const previous = projected.value
    if (next.length === previous.length && next.every((line, index) => {
      const old = previous[index]!
      return line.key === old.key && line.priceText === old.priceText &&
        line.condition === old.condition && line.top === old.top
    })) return
    projected.value = next
  }

  watch([controller, hasLines], ([chart, visible], _, onCleanup) => {
    if (!chart || !visible) return
    chart.useRenderer({
      id: LAYER_ID,
      role: 'overlay',
      pane: MAIN_PANE_ID,
      z: 0,
      visible: true,
      paint: (context) => project(context, visibleLines.value),
      dispose: () => { projected.value = [] },
    })
    onCleanup(() => chart.removeRenderer(LAYER_ID))
  }, { flush: 'post' })
  watch(visibleLines, () => controller.value?.requestRender(), { flush: 'post' })

  /** 只有已绑定支持周期的主品种且内置脚本已注册时提供创建上下文。 */
  const creationContext = computed(() => {
    const spec = primary()
    const service = alerts()
    const definition = script.value
    if (!spec?.period || !spec.adjust || !service || !definition ||
      !spec.instrument.capabilities.bars?.periods.some((period) => period === spec.period)) return null
    return {
      alerts: service,
      script: definition,
      spec: { instrument: spec.instrument, period: spec.period, adjust: spec.adjust },
    }
  })

  /** 打开时固定品种、周期、复权和价格。 */
  function create(priceText: string): void {
    if (creationContext.value) dialog.value = { ...creationContext.value, priceText }
  }

  /** 关闭警报：只停用规则，规则本身与历史仍留在警报面板。 */
  function disable(ruleId: AlertRuleId): void {
    try {
      alerts()?.setEnabled(ruleId, false)
    } catch (cause) {
      toast.show({ message: cause instanceof Error ? cause.message : String(cause), tone: 'danger' })
    }
  }

  return { dialog, projected, canCreate: () => creationContext.value !== null, create, disable }
}
