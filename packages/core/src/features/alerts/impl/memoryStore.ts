/**
 * 内存警报存储：与宿主存储同契约，供测试与无持久化宿主使用。
 *
 * 触发记录按自增 id 追加，并在追加的同一调用内裁到全局窗口。
 */
import type {
  AlertRule,
  AlertRuleId,
  AlertRuleRepository,
  AlertStore,
  AlertTrigger,
  AlertTriggerDraft,
  AlertTriggerRepository,
  AlertTriggerWindow,
} from '../types.js'

export interface MemoryAlertStoreOptions {
  /** 触发记录的全局滚动窗口。 */
  readonly maxLogs: number
}

/** 把触发记录按自增主键从新到旧排序。 */
function newestFirst(triggers: readonly AlertTrigger[]): readonly AlertTrigger[] {
  return triggers.slice().sort((left, right) => right.id - left.id)
}

/**
 * 创建内存警报存储。
 *
 * @param options - 触发记录窗口大小
 * @returns 规则与触发仓库共用一个实例
 */
export function createMemoryAlertStore(options: MemoryAlertStoreOptions): AlertStore {
  const rules = new Map<AlertRuleId, AlertRule>()
  let triggers: AlertTrigger[] = []
  let nextId = 1
  let disposed = false

  function requireActive(): void {
    if (disposed) throw new Error('Alert store is disposed')
  }

  const ruleRepository: AlertRuleRepository = {
    async list() {
      requireActive()
      return [...rules.values()].sort((left, right) => left.createdAt - right.createdAt)
    },
    async put(rule) {
      requireActive()
      rules.set(rule.id, rule)
    },
    async remove(id) {
      requireActive()
      rules.delete(id)
    },
  }

  const triggerRepository: AlertTriggerRepository = {
    async list() {
      requireActive()
      return newestFirst(triggers)
    },
    async append(draft: AlertTriggerDraft, completed?: AlertRule): Promise<AlertTriggerWindow> {
      requireActive()
      const trigger: AlertTrigger = Object.freeze({ id: nextId++, ...draft })
      triggers = [trigger, ...triggers].slice(0, options.maxLogs)
      if (completed) rules.set(completed.id, completed)
      return { trigger, triggers: newestFirst(triggers) }
    },
    async clear(ruleId?: AlertRuleId) {
      requireActive()
      triggers = ruleId === undefined ? [] : triggers.filter((item) => item.ruleId !== ruleId)
      return newestFirst(triggers)
    },
  }

  return {
    rules: ruleRepository,
    triggers: triggerRepository,
    async dispose() {
      if (disposed) return
      disposed = true
      rules.clear()
      triggers = []
    },
  }
}
