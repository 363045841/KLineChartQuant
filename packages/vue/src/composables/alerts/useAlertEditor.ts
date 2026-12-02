/** 图表和侧栏共用警报实例的编辑入口。 */
import type {
  AlertRule,
  AlertRuleId,
  AlertScriptDefinition,
  AlertService,
} from '@363045841yyt/klinechart-core/controllers'
import { computed, shallowRef, type Ref } from 'vue'

export type AlertEditorState = 'ready' | 'no-params' | 'no-script'

export interface AlertEditorTarget {
  readonly alerts: AlertService
  readonly rule: AlertRule
  readonly script: AlertScriptDefinition
}

/** 根据规则的编辑方式和脚本可用性判断入口状态。 */
export function alertEditorState(rule: AlertRule, script: AlertScriptDefinition | undefined): AlertEditorState {
  if (!script) return 'no-script'
  return rule.editorKind === 'script' && script.inputs.length === 0 ? 'no-params' : 'ready'
}

/** 以规则 ID 选中实例，两个入口复用同一个目标模型。 */
export function useAlertEditor(
  alerts: () => AlertService | null,
  rules: Readonly<Ref<readonly AlertRule[]>>,
  scripts: Readonly<Ref<readonly AlertScriptDefinition[]>>,
  reportError: (message: string | null) => void,
) {
  const selection = shallowRef<{ readonly alerts: AlertService; readonly id: AlertRuleId } | null>(null)
  const rulesById = computed(() => new Map(rules.value.map((rule) => [rule.id, rule])))
  const scriptsById = computed(() => new Map(scripts.value.map((script) => [script.id, script])))
  const scriptFor = (rule: AlertRule) => scriptsById.value.get(rule.definitionId)
  const editor = computed<AlertEditorTarget | null>(() => {
    const selected = selection.value
    if (!selected || selected.alerts !== alerts()) return null
    const rule = rulesById.value.get(selected.id)
    const script = rule && scriptFor(rule)
    return rule && script ? { alerts: selected.alerts, rule, script } : null
  })

  /** 投影标签时判断是否提供编辑动作。 */
  function canEdit(id: AlertRuleId): boolean {
    const rule = rulesById.value.get(id)
    return rule !== undefined && alertEditorState(rule, scriptFor(rule)) === 'ready'
  }

  /** 从当前服务读取实例，再选中弹窗目标。 */
  function openEditor(id: AlertRuleId): void {
    const service = alerts()
    const rule = rulesById.value.get(id)
    if (!service || !rule) return
    const state = alertEditorState(rule, scriptFor(rule))
    if (state === 'no-script') {
      closeEditor()
      reportError(`脚本不可用：${rule.definitionId}`)
      return
    }
    if (state !== 'ready' && state !== 'no-params') return
    reportError(null)
    selection.value = { alerts: service, id }
  }

  /** 关闭当前实例的编辑器。 */
  function closeEditor(): void {
    selection.value = null
  }

  return { canEdit, editor, openEditor, closeEditor }
}
