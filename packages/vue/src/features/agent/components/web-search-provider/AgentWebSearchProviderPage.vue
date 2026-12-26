<!-- 网络搜索提供商设置入口：概览卡片与提供商详情之间切换。 -->
<template>
  <WebSearchProviderOverview
    v-if="view.kind === 'overview'"
    :providers="filteredProviders"
    :search="searchQuery"
    :empty-message="emptyMessage"
    :selection="store.selection"
    :selection-error="store.selectionError"
    :active-provider-id="activeProviderId"
    :mode-value="modeValue"
    :mode-options="modeOptions"
    :locale="locale"
    @update:search="searchQuery = $event"
    @open="openProvider"
    @select-mode="selectMode"
    @select="selectProvider"
  />
  <WebSearchProviderDetailPage
    v-else-if="selectedProvider"
    :provider="selectedProvider"
    :active="selectedProvider.id === activeProviderId"
    :can-select="modeValue === 'provider'"
    :selection-error="store.selectionError"
    :locale="locale"
    @back="openOverview"
    @commit-api-key="(providerId, apiKey) => store.commitApiKey(providerId, apiKey)"
    @select="selectProvider"
  />
</template>

<script setup lang="ts">
  import { computed } from 'vue'
  import { type AgentLocale, getAgentCopy } from '../../agent-copy/index.js'
  import type { AgentWebSearchProviderSettingsStore } from '../../browser-agent/web-search-provider-settings/types.js'
  import { useWebSearchProviderPage } from './impl/useWebSearchProviderPage.js'
  import WebSearchProviderDetailPage from './WebSearchProviderDetailPage.vue'
  import WebSearchProviderOverview from './WebSearchProviderOverview.vue'

  const props = defineProps<{
    store: AgentWebSearchProviderSettingsStore
    locale: AgentLocale
  }>()
  const text = computed(() => getAgentCopy(props.locale))
  const {
    view,
    searchQuery,
    filteredProviders,
    selectedProvider,
    activeProviderId,
    modeValue,
    modeOptions,
    emptyMessage,
    openProvider,
    openOverview,
    selectMode,
    selectProvider,
  } = useWebSearchProviderPage(props.store, () => text.value)
</script>
