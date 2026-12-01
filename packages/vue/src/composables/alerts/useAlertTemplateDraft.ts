/** 侧栏模板警报入口：固定内置价格脚本，用当前图表末根收盘价预填价格。 */
import { formatLegendPrice, type SymbolSpec } from '@363045841yyt/klinechart-core'
import {
  createAlertCatalog,
  PRICE_ALERT_ID,
  type AlertScriptDefinition,
  type AlertService,
  type DefinitionRegistry,
} from '@363045841yyt/klinechart-core/controllers'
import { coreSignalToVueRef } from '@vue-src/utils/signalBridge.js'
import { computed, type ComputedRef } from 'vue'
import type { PriceAlertTarget } from './usePriceAlertForm.js'

/** 打开模板弹窗所需的完整上下文。 */
export interface AlertTemplateDraft {
  readonly alerts: AlertService
  readonly script: AlertScriptDefinition
  readonly target: PriceAlertTarget
}

/**
 * 只在图表给出收盘价、当前品种支持 K 线、服务就绪且内置模板已注册时提供创建入口。
 *
 * @param alerts 警报服务读取函数
 * @param spec 当前图表品种快照读取函数
 * @param close 图表末根收盘价读取函数
 * @param definitions 定义注册表；模板脚本从这里查找
 * @returns 模板弹窗上下文；任一条件不满足时为 null
 */
export function useAlertTemplateDraft(
  alerts: () => AlertService | null,
  spec: () => SymbolSpec | null,
  close: () => number | undefined,
  definitions: DefinitionRegistry,
): ComputedRef<AlertTemplateDraft | null> {
  const scripts = coreSignalToVueRef(createAlertCatalog(definitions))
  return computed(() => {
    const current = spec()
    const service = alerts()
    const script = scripts.value.find(({ id }) => id === PRICE_ALERT_ID)
    const price = close()
    if (!current?.period || !current.adjust || !service || !script ||
      typeof price !== 'number' || !Number.isFinite(price)) return null
    return {
      alerts: service,
      script,
      target: {
        mode: 'create',
        spec: { instrument: current.instrument, period: current.period, adjust: current.adjust },
        priceText: formatLegendPrice(price),
      },
    }
  })
}
