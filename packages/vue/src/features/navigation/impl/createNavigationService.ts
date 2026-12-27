/** 统一导航服务实现：History 快照是唯一事实来源，layers 只是其响应式投影。 */
import { shallowReadonly, shallowRef, type Ref } from 'vue'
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

/**
 * 创建导航服务实例。
 * @param history 历史存储端口。
 * @returns 服务与释放函数。
 */
export function createNavigationService(history: NavigationHistoryPort): NavigationServiceRuntime {
  const initial = history.read()
  if (initial === null) history.replace([])
  const current = shallowRef<readonly NavigationLayer[]>(initial ?? [])
  const unsubscribe = history.subscribe((layers) => {
    current.value = layers ?? []
  })

  const layers: Readonly<Ref<readonly NavigationLayer[]>> = shallowReadonly(current)

  const service: NavigationService = {
    layers,
    push(layer) {
      const next = [...current.value, layer]
      history.push(next)
      current.value = next
    },
    replace(layer) {
      if (current.value.length === 0) {
        throw new Error('Cannot replace the top navigation layer because the stack is empty.')
      }
      const next = [...current.value.slice(0, -1), layer]
      history.replace(next)
      current.value = next
    },
    pop() {
      if (current.value.length === 0) {
        throw new Error('Cannot pop navigation layer because the stack is empty.')
      }
      const next = current.value.slice(0, -1)
      history.go(-1)
      // 立即同步投影，避免重复触发返回时队列里出现两次 history.go(-1)。
      current.value = next
    },
    dismiss(kind: NavigationLayerKind) {
      const index = current.value.findIndex((layer) => layer.kind === kind)
      if (index < 0) {
        throw new Error(`Cannot dismiss navigation layer kind "${kind}" because it is not open.`)
      }
      history.go(index - current.value.length)
      current.value = current.value.slice(0, index)
    },
  }

  return {
    service,
    dispose: unsubscribe,
  }
}
