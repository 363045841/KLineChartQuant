// 会话设置页逻辑：标题总结模型下拉框复用模型池投影并提交显式选择。
import type { DropMenuGroup } from '@vue-src/components/common/menu/DropMenu.vue'
import { computed } from 'vue'
import type { TitleModelSelection } from '../../../agent-contracts.js'
import { type AgentLocale, getAgentCopy } from '../../../agent-copy/index.js'
import type { AgentProviderSettingsStore } from '../../../browser-agent/provider-settings/types.js'
import {
  providerModelName,
  providerModelPoolGroups,
} from '../../../browser-agent/provider-settings/impl/providerModelPool.js'

/** 跟随运行模型选项所在分组 ID；与 Provider 分组区分。 */
const FOLLOW_SESSION_GROUP_ID = 'title-model-follow-session'
/** 跟随运行模型选项 ID。 */
const FOLLOW_SESSION_ITEM_ID = 'session'

/** 会话设置页的标题模型选项、当前标签与提交入口。 */
export function useSessionSettings(
  store: AgentProviderSettingsStore,
  locale: () => AgentLocale,
) {
  const text = computed(() => getAgentCopy(locale()))
  const selection = computed<TitleModelSelection | null>(() => store.titleModel)
  const groups = computed<DropMenuGroup[]>(() => {
    const current = selection.value
    const fixed =
      current?.kind === 'fixed'
        ? { providerId: current.providerId, modelId: current.modelId }
        : null
    return [
      {
        id: FOLLOW_SESSION_GROUP_ID,
        label: '',
        items: [
          {
            id: FOLLOW_SESSION_ITEM_ID,
            label: text.value.titleModelFollowRun,
            selection: 'radio',
            checked: current?.kind === 'session',
          },
        ],
      },
      ...providerModelPoolGroups(store.snapshot, fixed),
    ]
  })
  const selectedLabel = computed(() => {
    const current = selection.value
    if (current === null) return ''
    if (current.kind === 'session') return text.value.titleModelFollowRun
    return providerModelName(store.snapshot, {
      providerId: current.providerId,
      modelId: current.modelId,
    })
  })

  /**
   * 选择标题总结模型：跟随运行模型或模型池中的固定模型。
   * @param groupId DropMenu 分组 ID。
   * @param itemId DropMenu 条目 ID。
   */
  async function selectTitleModel(groupId: string, itemId: string): Promise<void> {
    if (groupId === FOLLOW_SESSION_GROUP_ID) {
      if (itemId === FOLLOW_SESSION_ITEM_ID) {
        await store.selectTitleModel({ kind: 'session' })
      }
      return
    }
    await store.selectTitleModel({ kind: 'fixed', providerId: groupId, modelId: itemId })
  }

  return { text, groups, selectedLabel, selectTitleModel }
}
