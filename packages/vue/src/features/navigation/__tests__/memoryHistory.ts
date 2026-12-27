/** 测试用内存历史端口：模拟浏览器 history.state 与 popstate 的同步语义。 */
import type { NavigationHistoryPort, NavigationLayer } from '../types.js'

/** 内存历史端口与当前快照读取。 */
export interface MemoryNavigationHistory {
  readonly port: NavigationHistoryPort
  /** 当前栈顶快照（最后一条历史记录）。 */
  current(): readonly NavigationLayer[] | null
  /** 历史记录条数，初始有一条空记录。 */
  size(): number
}

/**
 * 创建与浏览器语义一致的同步历史端口。
 * @param initial 初始 history.state 中的层栈；省略表示没有本服务数据。
 * @returns 可供导航服务使用的端口与诊断方法。
 */
export function createMemoryNavigationHistory(
  initial: readonly NavigationLayer[] | null = null,
): MemoryNavigationHistory {
  const entries: Array<readonly NavigationLayer[] | null> = [initial]
  let index = 0
  const listeners = new Set<(layers: readonly NavigationLayer[] | null) => void>()

  const emit = (): void => {
    const layers = entries[index] ?? null
    listeners.forEach((listener) => listener(layers))
  }

  const port: NavigationHistoryPort = {
    read: () => entries[index] ?? null,
    push(layers) {
      entries.splice(index + 1)
      entries.push([...layers])
      index = entries.length - 1
    },
    replace(layers) {
      entries[index] = [...layers]
    },
    go(delta) {
      const next = index + delta
      if (next < 0 || next >= entries.length) return
      index = next
      emit()
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }

  return {
    port,
    current: () => entries[index] ?? null,
    size: () => entries.length,
  }
}
