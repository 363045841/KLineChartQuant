// Agent 聊天面板与设置页面共享的偏好和 Provider 状态。
import { loadPreference } from '@vue-src/utils/loadPreference.js'
import { type InjectionKey, ref, watch } from 'vue'
import type { AgentClient } from '../../agent-contracts.js'
import {
  createAgentProviderSettingsPinia,
  useAgentProviderSettingsStore,
} from '../../browser-agent/provider-settings/impl/agent-provider-settings-store.js'
import {
  agentWorkspacePreferencesPersistence,
  defaultAgentWorkspacePreferences,
} from './agent-workspace-preferences.js'

export const AGENT_SETTINGS: InjectionKey<ReturnType<typeof useAgentSettings>> = Symbol('agent-settings')

/** 创建当前宿主的 Agent 设置，按需连接已有 Agent 客户端。 */
export function useAgentSettings(connect: () => AgentClient | Promise<AgentClient>) {
  const preferences =
    loadPreference(agentWorkspacePreferencesPersistence.load) ?? defaultAgentWorkspacePreferences()
  const locale = ref(preferences.locale)
  const mode = ref(preferences.mode)
  const collapseReasoning = ref(preferences.collapseReasoning)
  const provider = useAgentProviderSettingsStore(createAgentProviderSettingsPinia())

  watch([locale, mode, collapseReasoning], () => {
    agentWorkspacePreferencesPersistence.schedule(() => ({
      locale: locale.value,
      mode: mode.value,
      collapseReasoning: collapseReasoning.value,
    }))
  })

  /** 连接宿主并绑定设置命令，返回聊天面板可共用的客户端。 */
  async function client(): Promise<AgentClient> {
    const value = await connect()
    provider.bindAdmin(value, value)
    return value
  }

  return { locale, mode, collapseReasoning, provider, client }
}
