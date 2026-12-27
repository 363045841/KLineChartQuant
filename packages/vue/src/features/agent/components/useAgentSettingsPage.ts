// 进入 Agent 设置页时按需加载对应设置域，离开时清理页面级错误状态。

import type { AgentSettingsPageId } from '@vue-src/components/settings/types.js'
import { onMounted, onScopeDispose, shallowRef } from 'vue'
import { toAgentErrorView } from '../agent-error-view.js'
import type { useAgentSettings } from '../workspace/impl/useAgentSettings.js'

/** 从同一 Agent 客户端加载当前子页的设置，提供显式加载和失败状态。 */
export function useAgentSettingsPage(
  page: AgentSettingsPageId,
  settings: ReturnType<typeof useAgentSettings>,
) {
  const state = shallowRef<{ phase: 'loading' | 'ready' } | { phase: 'error'; message: string }>({
    phase: 'loading',
  })
  let disposed = false

  /** 获取子页所需的宿主数据，界面偏好直接读取本地状态。 */
  async function load(): Promise<void> {
    if (page === 'agent-interface') {
      state.value = { phase: 'ready' }
      return
    }
    state.value = { phase: 'loading' }
    try {
      await settings.client()
      if (disposed) return
      if (page === 'agent-provider' || page === 'agent-session') await settings.provider.load()
      else if (page === 'agent-tools') await settings.tools.loadTools()
      else if (page === 'agent-web-search-provider') await settings.webSearchProvider.load()
      if (!disposed) state.value = { phase: 'ready' }
    } catch (error) {
      if (!disposed) state.value = { phase: 'error', message: toAgentErrorView(error).message }
    }
  }

  onMounted(load)
  onScopeDispose(() => {
    disposed = true
    if (page === 'agent-tools') settings.tools.clearError()
  })

  return { state, load }
}
