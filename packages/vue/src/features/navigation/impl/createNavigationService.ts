/** 统一导航服务实现：层栈即时更新，完整快照串行写入 History，避免异步遍历与同步写互相覆盖。 */
import { shallowReadonly, shallowRef, type Ref } from 'vue'
import { isRecord } from './historyState.js'
import type {
  NavigationHistoryPort,
  NavigationLayer,
  NavigationLayerKind,
  NavigationService,
} from '../types.js'

/** 服务实例与解绑能力；解绑由 provide 生命周期的持有者负责。 */
export interface NavigationServiceRuntime {
  readonly service: NavigationService
  dispose(): void
}

/** 等待落地的 History 写入命令；snapshot 是该命令完成后的完整层栈。 */
type NavigationCommand =
  | { readonly type: 'push'; readonly snapshot: readonly NavigationLayer[] }
  | { readonly type: 'replace'; readonly snapshot: readonly NavigationLayer[] }
  | {
      readonly type: 'traverse'
      readonly snapshot: readonly NavigationLayer[]
      readonly delta: number
    }

/** 比较两份可序列化快照，避免把异步遍历到达的旧历史项误认为目标状态。 */
function sameNavigationValue(left: unknown, right: unknown): boolean {
  if (Object.is(left, right)) return true
  if (Array.isArray(left) || Array.isArray(right)) {
    if (!Array.isArray(left) || !Array.isArray(right) || left.length !== right.length) return false
    return left.every((value, index) => sameNavigationValue(value, right[index]))
  }
  if (isRecord(left) && isRecord(right)) {
    const leftKeys = Object.keys(left)
    const rightKeys = Object.keys(right)
    if (leftKeys.length !== rightKeys.length) return false
    return leftKeys.every(
      (key) => key in right && sameNavigationValue(left[key], right[key]),
    )
  }
  return false
}

/** 判断浏览器当前到达的层栈是否就是排队命令预期提交的层栈。 */
function sameNavigationSnapshot(
  left: readonly NavigationLayer[],
  right: readonly NavigationLayer[],
): boolean {
  return (
    left.length === right.length &&
    left.every((layer, index) => sameNavigationValue(layer, right[index]))
  )
}

/**
 * 创建导航服务实例。
 * @param history 历史存储端口。
 * @returns 服务与释放函数。
 */
export function createNavigationService(history: NavigationHistoryPort): NavigationServiceRuntime {
  const initial = history.read()
  if (initial === null) history.replace([])
  const current = shallowRef<readonly NavigationLayer[]>(initial ?? [])
  const queue: Array<NavigationCommand> = []
  let activeTraverse: Extract<NavigationCommand, { type: 'traverse' }> | null = null
  let disposed = false

  const layers: Readonly<Ref<readonly NavigationLayer[]>> = shallowReadonly(current)

  /** 依次提交命令；遇到历史遍历时等待 popstate 到达后再继续后续写入。 */
  function drain(): void {
    if (disposed || activeTraverse) return
    const command = queue.shift()
    if (!command) return
    if (command.type === 'push') {
      history.push(command.snapshot)
      drain()
      return
    }
    if (command.type === 'replace') {
      history.replace(command.snapshot)
      drain()
      return
    }
    activeTraverse = command
    history.go(command.delta)
  }

  /** 将命令加入串行队列并尝试立即执行。 */
  function enqueue(command: NavigationCommand): void {
    queue.push(command)
    drain()
  }

  /** 提交完整层栈并排队写入 History。 */
  function commit(snapshot: readonly NavigationLayer[]): void {
    current.value = snapshot
  }

  const unsubscribe = history.subscribe((layersSnapshot) => {
    if (disposed) return
    const actual = layersSnapshot ?? []
    if (activeTraverse) {
      const expected = activeTraverse.snapshot
      activeTraverse = null
      if (sameNavigationSnapshot(actual, expected)) {
        drain()
        return
      }
      // 外部历史操作抢占了待完成遍历：丢弃未落地的意图，以浏览器实际快照为准。
      queue.length = 0
      commit(actual)
      return
    }
    queue.length = 0
    commit(actual)
  })

  const service: NavigationService = {
    layers,
    push(layer) {
      const snapshot = [...current.value, layer]
      commit(snapshot)
      enqueue({ type: 'push', snapshot })
    },
    replace(layer) {
      if (current.value.length === 0) {
        throw new Error('Cannot replace the top navigation layer because the stack is empty.')
      }
      const snapshot = [...current.value.slice(0, -1), layer]
      commit(snapshot)
      enqueue({ type: 'replace', snapshot })
    },
    pop() {
      if (current.value.length === 0) {
        throw new Error('Cannot pop navigation layer because the stack is empty.')
      }
      const snapshot = current.value.slice(0, -1)
      commit(snapshot)
      enqueue({ type: 'traverse', snapshot, delta: -1 })
    },
    dismiss(kind: NavigationLayerKind) {
      const index = current.value.findIndex((layer) => layer.kind === kind)
      if (index < 0) {
        throw new Error(`Cannot dismiss navigation layer kind "${kind}" because it is not open.`)
      }
      const delta = index - current.value.length
      const snapshot = current.value.slice(0, index)
      commit(snapshot)
      enqueue({ type: 'traverse', snapshot, delta })
    },
  }

  return {
    service,
    dispose() {
      disposed = true
      queue.length = 0
      activeTraverse = null
      unsubscribe()
    },
  }
}
