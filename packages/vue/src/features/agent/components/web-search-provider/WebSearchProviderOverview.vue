<!-- 网络搜索提供商概览：搜索方式、搜索与共享卡片网格。 -->
<template>
  <div class="settings-page">
    <section v-if="selection" class="settings-group">
      <SettingsRow :label="text.webSearchMode">
        <BaseSegmentedControl
          :model-value="modeValue"
          :options="modeOptions"
          :aria-label="text.webSearchMode"
          @update:model-value="emit('select-mode', $event)"
        />
      </SettingsRow>
      <p v-if="selectionError" class="settings-form-error" role="alert">
        {{ selectionError.message }}
      </p>
    </section>
    <SearchField
      class="settings-overview__search"
      :model-value="search"
      :placeholder="text.providerSearchPlaceholder"
      :aria-label="text.providerSearchPlaceholder"
      @update:model-value="emit('update:search', $event)"
    />
    <BaseOverviewGrid v-if="providers.length > 0">
      <WebSearchProviderCard
        v-for="provider in providers"
        :key="provider.id"
        :provider="provider"
        :active="provider.id === activeProviderId"
        :can-select="modeValue === 'provider'"
        :locale="locale"
        @open="emit('open', $event)"
        @select="emit('select', $event)"
      />
    </BaseOverviewGrid>
    <SettingsPageState v-else role="status">{{ emptyMessage }}</SettingsPageState>
  </div>
</template>

<script setup lang="ts">
  import '@vue-src/components/settings/impl/settings-page.css'
  import SettingsPageState from '@vue-src/components/settings/impl/SettingsPageState.vue'

  import BaseOverviewGrid from '@vue-src/components/common/card/BaseOverviewGrid.vue'
  import BaseSegmentedControl from '@vue-src/components/common/form/BaseSegmentedControl.vue'
  import SearchField from '@vue-src/components/common/form/SearchField.vue'
  import SettingsRow from '@vue-src/components/settings/impl/SettingsRow.vue'
  import type { AgentErrorView, WebSearchSelection } from '../../agent-contracts.js'
  import { computed } from 'vue'
  import { type AgentLocale, getAgentCopy } from '../../agent-copy/index.js'
  import type { AgentWebSearchProviderSettingsView } from '../../browser-agent/web-search-provider-settings/types.js'
  import type { WebSearchProviderMode } from './types.js'
  import WebSearchProviderCard from './WebSearchProviderCard.vue'

  const props = defineProps<{
    providers: readonly AgentWebSearchProviderSettingsView[]
    search: string
    emptyMessage: string
    selection: WebSearchSelection | null
    selectionError: AgentErrorView | null
    activeProviderId: string | null
    modeValue: WebSearchProviderMode
    modeOptions: readonly { value: WebSearchProviderMode; label: string }[]
    locale: AgentLocale
  }>()
  const emit = defineEmits<{
    'update:search': [value: string]
    open: [providerId: string]
    'select-mode': [mode: WebSearchProviderMode]
    select: [providerId: string]
  }>()
  const text = computed(() => getAgentCopy(props.locale))
</script>
