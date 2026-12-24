// Agent 聊天面板与设置页面共享的偏好和三个独立设置模块。
import { loadPreference } from '@vue-src/utils/loadPreference.js'
import { createPinia } from 'pinia'
import { type InjectionKey, ref, watch } from 'vue'
import type { AgentClient } from '../../agent-contracts.js'
import { useAgentProviderSettingsStore } from '../../browser-agent/provider-settings/impl/agent-provider-settings-store.js'
import { useAgentToolSettingsStore } from '../../browser-agent/tool-settings/impl/agent-tool-settings-store.js'
import { useAgentWebSearchProviderSettingsStore } from '../../browser-agent/web-search-provider-settings/impl/agent-web-search-provider-settings-store.js'
import {
  agentWorkspacePreferencesPersistence,
  defaultAgentWorkspacePreferences,
} from './agent-workspace-preferences.js'

export const AGENT_SETTINGS: InjectionKey<ReturnType<typeof useAgentSettings>> =
  Symbol('agent-settings')

/** 创建当前宿主的 Agent 设置，按需连接已有 Agent 客户端。 */
export function useAgentSettings(connect: () => AgentClient | Promise<AgentClient>) {
  const preferences =
    loadPreference(agentWorkspacePreferencesPersistence.load) ?? defaultAgentWorkspacePreferences()
  const locale = ref(preferences.locale)
  const mode = ref(preferences.mode)
  const collapseReasoning = ref(preferences.collapseReasoning)
  const pinia = createPinia()
  const provider = useAgentProviderSettingsStore(pinia)
  const tools = useAgentToolSettingsStore(pinia)
  const webSearchProvider = useAgentWebSearchProviderSettingsStore(pinia)

  watch([locale, mode, collapseReasoning], () => {
    agentWorkspacePreferencesPersistence.schedule(() => ({
      locale: locale.value,
      mode: mode.value,
      collapseReasoning: collapseReasoning.value,
    }))
  })

  /** 把同一客户端绑定到各设置模块，避免各页面重复绑定。 */
  function bind(current: AgentClient): void {
    provider.bindAdmin(current)
    tools.bindAdmin(current)
    webSearchProvider.bindAdmin(current)
  }

  /** 连接宿主并绑定设置命令，返回聊天面板可共用的客户端。 */
  async function client(): Promise<AgentClient> {
    const value = await connect()
    bind(value)
    return value
  }

  return {
    locale,
    mode,
    collapseReasoning,
    provider,
    tools,
    webSearchProvider,
    bind,
    client,
  }
}
