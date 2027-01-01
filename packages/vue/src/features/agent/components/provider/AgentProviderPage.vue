<!-- 提供商设置入口：在卡片概览、新建、提供商详情与模型能力页之间切换。 -->
<template>
  <ProviderOverview
    v-if="view.kind === 'overview'"
    :provider-busy="store.providerBusy"
    :providers="visibleProviders"
    :disabled-providers="disabledProviders"
    :error="store.errors.provider"
    :search="search"
    :locale="locale"
    @update:search="search = $event"
    @open="openProvider"
    @enable="enableProvider"
    @create="openCreate"
  />
  <ProviderCreatePage
    v-else-if="view.kind === 'create'"
    :store="store"
    :locale="locale"
    @back="openOverview"
    @created="openProvider"
  />
  <ProviderModelCapabilitiesPage
    v-else-if="view.kind === 'capabilities'"
    :store="store"
    :provider="view.provider"
    :model="view.model"
    :locale="locale"
    @back="closeModelCapabilities"
  />
  <ProviderDetailPage
    v-else-if="view.kind === 'detail'"
    :store="store"
    :provider="view.provider"
    :locale="locale"
    @back="openOverview"
    @model-capabilities="handleModelCapabilities"
  />
</template>

<script setup lang="ts">
  import type { ProviderModelView } from '@vue-src/features/agent/agent-contracts.js'
  import type { AgentLocale } from '@vue-src/features/agent/agent-copy/index.js'
  import type { AgentProviderSettingsStore } from '@vue-src/features/agent/browser-agent/provider-settings/types.js'
  import { useProviderPage } from './impl/useProviderPage.js'
  import ProviderCreatePage from './ProviderCreatePage.vue'
  import ProviderDetailPage from './ProviderDetailPage.vue'
  import ProviderModelCapabilitiesPage from './ProviderModelCapabilitiesPage.vue'
  import ProviderOverview from './ProviderOverview.vue'

  const props = defineProps<{ store: AgentProviderSettingsStore; locale: AgentLocale }>()
  const {
    view,
    search,
    visibleProviders,
    disabledProviders,
    openOverview,
    openCreate,
    openProvider,
    openModelCapabilities,
    closeModelCapabilities,
    enableProvider,
  } = useProviderPage(props.store)

  /** 从详情页进入当前提供商下所选模型的能力设置页。 */
  function handleModelCapabilities(model: ProviderModelView): void {
    if (view.value.kind !== 'detail') return
    openModelCapabilities(view.value.provider.id, model.id)
  }
</script>
