<!-- 提供商设置入口：在卡片概览、新建提供商与提供商详情之间切换。 -->
<template>
  <ProviderOverview
    v-if="view.kind === 'overview'"
    :providers="visibleProviders"
    :catalog-states="store.catalogStates"
    :search="search"
    :locale="locale"
    @update:search="search = $event"
    @open="openProvider"
    @create="openCreate"
  />
  <ProviderCreatePage
    v-else-if="view.kind === 'create'"
    :store="store"
    :locale="locale"
    @back="openOverview"
    @created="openProvider"
  />
  <ProviderDetailPage
    v-else-if="selectedProvider"
    :store="store"
    :provider="selectedProvider"
    :locale="locale"
    @back="openOverview"
  />
</template>

<script setup lang="ts">
  import type { AgentProviderSettingsStore } from '@vue-src/features/agent/browser-agent/provider-settings/types.js'
  import type { AgentLocale } from '@vue-src/features/agent/agent-copy/index.js'
  import { useProviderPage } from './impl/useProviderPage.js'
  import ProviderCreatePage from './ProviderCreatePage.vue'
  import ProviderDetailPage from './ProviderDetailPage.vue'
  import ProviderOverview from './ProviderOverview.vue'

  const props = defineProps<{ store: AgentProviderSettingsStore; locale: AgentLocale }>()
  const {
    view,
    search,
    visibleProviders,
    selectedProvider,
    openOverview,
    openCreate,
    openProvider,
  } = useProviderPage(props.store)
</script>
