<!-- Agent 子页共用加载和错误反馈，每个设置域只读取自己的状态。 -->
<template>
  <p v-if="state.phase === 'loading'" role="status">{{ text.workspaceInitializing }}</p>
  <div v-else-if="state.phase === 'error'" role="alert" class="agent-settings-page__error">
    {{ state.message }} <BaseButton @click="load">{{ text.retry }}</BaseButton>
  </div>
  <div v-else class="agent-settings-page">
    <div v-if="pageError && page !== 'agent-interface'" role="alert" class="agent-settings-page__error">
      {{ pageError.message }}
      <BaseButton @click="load">{{ text.retry }}</BaseButton>
    </div>
    <AgentProviderPage v-if="page === 'agent-provider'" :store="provider" :locale="locale" />
    <AgentToolsPage v-else-if="page === 'agent-tools'" :store="tools" :locale="locale" />
    <AgentWebSearchProviderPage
      v-else-if="page === 'agent-web-search-provider'"
      :store="webSearchProvider"
      :locale="locale"
    />
    <SettingsCard v-else>
      <SettingsRow :label="text.language">
        <SettingsSelect :value="locale" :label="text.language" :options="AGENT_LOCALE_OPTIONS" @update="setLocale" />
      </SettingsRow>
      <SettingsRow :label="text.collapseReasoning">
        <ToggleSwitch v-model="collapseReasoning" :label="text.collapseReasoning" />
      </SettingsRow>
    </SettingsCard>
  </div>
</template>

<script setup lang="ts">
  import BaseButton from '@vue-src/components/common/button/BaseButton.vue'
  import ToggleSwitch from '@vue-src/components/common/form/ToggleSwitch.vue'
  import SettingsCard from '@vue-src/components/settings/impl/SettingsCard.vue'
  import SettingsRow from '@vue-src/components/settings/impl/SettingsRow.vue'
  import SettingsSelect from '@vue-src/components/settings/impl/SettingsSelect.vue'
  import type { AgentSettingsPageId } from '@vue-src/components/settings/impl/useSettingsNavigation.js'
  import { computed } from 'vue'
  import { AGENT_LOCALE_OPTIONS, getAgentCopy } from '../agent-copy/index.js'
  import type { useAgentSettings } from '../workspace/impl/useAgentSettings.js'
  import AgentToolsPage from './AgentToolsPage.vue'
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

<style scoped>
  .agent-settings-page { display: grid; gap: var(--klc-space-12); }
  .agent-settings-page__error { color: var(--klc-color-ui-danger-text); overflow-wrap: anywhere; }
</style>
