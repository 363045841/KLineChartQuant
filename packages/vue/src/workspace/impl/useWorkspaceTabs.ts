/** 标签状态只发布成功提交的快照；本地操作有序，跨窗口操作由 IndexedDB 事务串行化。 */
import { computed, reactive, ref, shallowRef } from 'vue'
import type { WorkspaceTabPresentation } from '../types.js'
import {
  createBlankTab,
  reorderTabs,
  type TabDropTarget,
  type TabPlacement,
  type WorkspaceTab,
  type WorkspaceTabs,
} from './workspace-tabs.js'
import { openWorkspaceTabsStore } from './workspace-tabs-store.js'

/** 组装某个工作区的标签操作；所有操作均返回提交完成的 Promise。 */
export function useWorkspaceTabs(workspaceId: string) {
  const store = openWorkspaceTabsStore(workspaceId)
  const state = shallowRef<WorkspaceTabs>({ tabs: [], activeTabId: '' })
  const ready = ref(false)
  const error = ref('')
  const presentation = reactive(new Map<string, WorkspaceTabPresentation>())
  let queue: Promise<unknown> = Promise.resolve()

  /** 显示失败原因，调用方仍可通过原 Promise 判断提交结果。 */
  function reportError(cause: unknown): void {
    error.value = cause instanceof Error ? cause.message : String(cause)
  }

  /** 按调用顺序执行，包括初始化、重读和移交；失败不会卡住后续操作。 */
  function run<T>(operation: () => Promise<T>): Promise<T> {
    const result = queue.then(async () => {
      const value = await operation()
      error.value = ''
      return value
    })
    queue = result.catch(reportError)
    return result
  }

  /** 发布新快照，释放已离开本窗口的标题。 */
  function publish(next: WorkspaceTabs): void {
    for (const id of presentation.keys()) {
      if (!next.tabs.some((tab) => tab.id === id)) presentation.delete(id)
    }
    state.value = next
  }

  /** 在最新持久化集合上修改，成功后才刷新本窗口。 */
  function commit(change: (current: WorkspaceTabs) => WorkspaceTabs): Promise<void> {
    return run(async () => {
      publish(await store.update(change))
    })
  }

  /** 初始化落盘完成后才挂载图表，刚创建的标签可以立即被其他窗口接管。 */
  function restore(initialTabs: readonly WorkspaceTab[] | null): Promise<void> {
    return run(async () => {
      publish(await store.initialize(initialTabs))
      ready.value = true
    })
  }

  /** 创建标签并切换；在其他窗口修改之后也不会覆盖其提交。 */
  function createTab(): Promise<void> {
    const tab = createBlankTab()
    return commit((current) => ({ tabs: [...current.tabs, tab], activeTabId: tab.id }))
  }

  /** 只激活当前仍存在的标签。 */
  function activate(tabId: string): Promise<void> {
    return commit((current) =>
      current.activeTabId === tabId || !current.tabs.some((tab) => tab.id === tabId)
        ? current
        : { ...current, activeTabId: tabId },
    )
  }

  /** 标签标题和图标由图表提供，不写入标签存档。 */
  function present(tabId: string, value: WorkspaceTabPresentation): void {
    if (state.value.tabs.some((tab) => tab.id === tabId)) presentation.set(tabId, value)
  }

  /** 用户不能关闭最后一个标签；不存在的标签不触发写入。 */
  function removeTab(tabId: string): Promise<void> {
    return commit((current) => {
      if (current.tabs.length <= 1 || !current.tabs.some((tab) => tab.id === tabId)) return current
      const remaining = current.tabs.filter((tab) => tab.id !== tabId)
      return {
        tabs: remaining,
        activeTabId: current.activeTabId === tabId ? remaining[0]!.id : current.activeTabId,
      }
    })
  }

  /** 在当前提交顺序上重排，活动标签不变。 */
  function moveTab(tabId: string, targetId: string, placement: TabPlacement): Promise<void> {
    return commit((current) => {
      const tabs = reorderTabs(current.tabs, tabId, targetId, placement)
      return tabs === current.tabs ? current : { ...current, tabs }
    })
  }

  /** 原子移交源、目标；事务失败时内存和数据库两边都保持原状态。 */
  function adopt(
    fromWorkspaceId: string,
    tabId: string,
    target: TabDropTarget | null = null,
  ): Promise<{ adopted: boolean; sourceEmptied: boolean }> {
    return run(async () => {
      if (fromWorkspaceId === workspaceId) return { adopted: false, sourceEmptied: false }
      const result = await store.adopt(fromWorkspaceId, tabId, target)
      if (result.destination) publish(result.destination)
      return { adopted: result.adopted, sourceEmptied: result.sourceEmptied }
    })
  }

  /** 只发布最新提交的快照，不把空的源工作区重新初始化。 */
  function reload(): Promise<void> {
    return run(async () => {
      const restored = await store.load()
      if (!restored) throw new Error('工作区存档不存在')
      publish(restored)
    })
  }

  return {
    tabs: computed(() => state.value.tabs.map((tab) => ({ ...tab, ...presentation.get(tab.id) }))),
    activeTabId: computed(() => state.value.activeTabId),
    needsTabSelection: computed(
      () => state.value.tabs.length > 0 &&
        !state.value.tabs.some((tab) => tab.id === state.value.activeTabId),
    ),
    ready,
    error,
    reportError,
    restore,
    createTab,
    activate,
    present,
    removeTab,
    moveTab,
    adopt,
    reload,
    /** 等待已排队操作结束后关闭存储连接。 */
    async dispose(): Promise<void> {
      await queue
      await store.dispose()
    },
  }
}
