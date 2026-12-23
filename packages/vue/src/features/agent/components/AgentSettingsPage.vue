<!-- Agent 子页共用加载和错误反馈，偏好与聊天面板共用状态。 -->
<template>
  <p v-if="state.phase === 'loading'" role="status">{{ text.workspaceInitializing }}</p>
  <div v-else-if="state.phase === 'error'" role="alert" class="agent-settings-page__error">
    {{ state.message }} <BaseButton @click="load">{{ text.retry }}</BaseButton>
  </div>
  <div v-else class="agent-settings-page">
    <div v-if="provider.error && page !== 'agent-interface'" role="alert" class="agent-settings-page__error">
      {{ provider.error.message }}
      <BaseButton @click="load">{{ text.retry }}</BaseButton>
    </div>
    <AgentProviderPage v-if="page === 'agent-provider'" :store="provider" :locale="locale" />
    <AgentToolsPage v-else-if="page === 'agent-tools'" :store="provider" :locale="locale" />
    <AgentWebSearchPage v-else-if="page === 'agent-web-search'" :store="provider" :locale="locale" />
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
  import AgentProviderPage from './AgentProviderPage.vue'
  import AgentToolsPage from './AgentToolsPage.vue'
  import AgentWebSearchPage from './AgentWebSearchPage.vue'
  import { useAgentSettingsPage } from './useAgentSettingsPage.js'

  const props = defineProps<{ page: AgentSettingsPageId; settings: ReturnType<typeof useAgentSettings> }>()
  const { provider, locale, collapseReasoning } = props.settings
  const text = computed(() => getAgentCopy(locale.value))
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
