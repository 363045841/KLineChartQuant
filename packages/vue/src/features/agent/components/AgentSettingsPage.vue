<!-- Agent 子页共用加载和错误反馈，每个设置域只读取自己的状态。 -->
<template>
  <SettingsPageState v-if="state.phase === 'loading'" role="status">
    {{ text.workspaceInitializing }}
  </SettingsPageState>
  <SettingsPageState v-else-if="state.phase === 'error'" role="alert">
    {{ state.message }}
    <template #actions>
      <BaseButton variant="link" size="sm" @click="load">{{ text.retry }}</BaseButton>
    </template>
  </SettingsPageState>
  <div v-else class="settings-page">
    <div v-if="pageError && page !== 'agent-interface'" role="alert" class="settings-form-error">
      {{ pageError.message }}
      <BaseButton variant="link" size="sm" @click="load">{{ text.retry }}</BaseButton>
    </div>
    <AgentProviderPage v-if="page === 'agent-provider'" :store="provider" :locale="locale" />
    <AgentSessionSettingsPage
      v-else-if="page === 'agent-session'"
      :store="provider"
      :locale="locale"
    />
    <AgentToolsPage v-else-if="page === 'agent-tools'" :store="tools" :locale="locale" />
    <AgentWebSearchProviderPage
      v-else-if="page === 'agent-web-search-provider'"
      :store="webSearchProvider"
      :locale="locale"
    />
    <template v-else>
      <section class="settings-group">
        <h4 class="settings-group-title">{{ text.languageSection }}</h4>
        <SettingsRow :label="text.language" :item-id="AGENT_INTERFACE_ITEM_IDS.language">
          <SettingsSelect :value="locale" :label="text.language" :options="AGENT_LOCALE_OPTIONS" @update="setLocale" />
        </SettingsRow>
      </section>
      <section class="settings-group">
        <h4 class="settings-group-title">{{ text.conversationSection }}</h4>
        <SettingsItemTarget :item-id="AGENT_INTERFACE_ITEM_IDS.collapseReasoning">
          <BaseCheckbox v-model="collapseReasoning">{{ text.collapseReasoning }}</BaseCheckbox>
        </SettingsItemTarget>
      </section>
    </template>
  </div>
</template>

<script setup lang="ts">
  import BaseButton from '@vue-src/components/common/button/BaseButton.vue'
  import BaseCheckbox from '@vue-src/components/common/form/BaseCheckbox.vue'
  import SettingsItemTarget from '@vue-src/components/settings/impl/SettingsItemTarget.vue'
  import SettingsPageState from '@vue-src/components/settings/impl/SettingsPageState.vue'
  import SettingsRow from '@vue-src/components/settings/impl/SettingsRow.vue'
  import SettingsSelect from '@vue-src/components/settings/impl/SettingsSelect.vue'
  import { AGENT_INTERFACE_ITEM_IDS } from '@vue-src/components/settings/impl/settingsCatalog.js'
  import type { AgentSettingsPageId } from '@vue-src/components/settings/types.js'
  import '@vue-src/components/settings/impl/settings-page.css'
  import { computed } from 'vue'
  import { AGENT_LOCALE_OPTIONS, getAgentCopy } from '../agent-copy/index.js'
  import type { useAgentSettings } from '../workspace/impl/useAgentSettings.js'
  import AgentToolsPage from './AgentToolsPage.vue'
  import AgentSessionSettingsPage from './agent-session-settings/AgentSessionSettingsPage.vue'
  import AgentProviderPage from './provider/AgentProviderPage.vue'
  import { useAgentSettingsPage } from './useAgentSettingsPage.js'
  import AgentWebSearchProviderPage from './web-search-provider/AgentWebSearchProviderPage.vue'

  const props = defineProps<{
    page: AgentSettingsPageId
    settings: ReturnType<typeof useAgentSettings>
  }>()
  const { provider, tools, webSearchProvider, locale, collapseReasoning } = props.settings
  const text = computed(() => getAgentCopy(locale.value))
  const pageError = computed(() => {
    switch (props.page) {
      case 'agent-provider':
      case 'agent-session':
        return provider.errors.snapshot
      case 'agent-tools':
        return tools.error
      case 'agent-web-search-provider':
        return webSearchProvider.snapshotError
      default:
        return null
    }
  })
  const { state, load } = useAgentSettingsPage(props.page, props.settings)

  /** 保存用户从已有语言选项选出的值。 */
  function setLocale(value: string): void {
    const option = AGENT_LOCALE_OPTIONS.find((item) => item.value === value)
    if (option) locale.value = option.value
  }
</script>
