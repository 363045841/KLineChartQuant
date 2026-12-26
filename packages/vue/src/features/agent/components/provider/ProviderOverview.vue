<!-- 提供商概览：搜索、添加卡片与宽松的提供商卡片网格。 -->
<template>
  <div
    class="settings-page"
    :class="{ 'settings-overview--empty': providers.length === 0 && search.trim() }"
  >
    <SearchField
      class="settings-overview__search"
      :model-value="search"
      :placeholder="text.providerSearchPlaceholder"
      :aria-label="text.providerSearchPlaceholder"
      @update:model-value="emit('update:search', $event)"
    />
    <BaseOverviewGrid v-if="providers.length > 0 || !search.trim()">
      <ProviderAddCard
        v-if="!search.trim()"
        :title="text.addProvider"
        :hint="text.addProviderHint"
        @create="emit('create')"
      />
      <ProviderCard
        v-for="provider in providers"
        :key="provider.id"
        :provider="provider"
        :model-count="providerAvailableModelCount(catalogStates[provider.id])"
        :locale="locale"
        @open="emit('open', $event)"
      />
    </BaseOverviewGrid>
    <p v-if="providers.length === 0 && search.trim()" class="settings-empty" role="status">
      {{ text.noProvidersMatch }}
    </p>
  </div>
</template>

<script setup lang="ts">
  import '@vue-src/components/settings/impl/settings-page.css'
  import BaseOverviewGrid from '@vue-src/components/common/card/BaseOverviewGrid.vue'
  import SearchField from '@vue-src/components/common/form/SearchField.vue'
  import type { ProviderView } from '@vue-src/features/agent/agent-contracts.js'
  import { type AgentLocale, getAgentCopy } from '@vue-src/features/agent/agent-copy/index.js'
  import {
    type ProviderCatalogState,
    providerAvailableModelCount,
  } from '@vue-src/features/agent/browser-agent/provider-settings/types.js'
  import { computed } from 'vue'
  import ProviderAddCard from './ProviderAddCard.vue'
  import ProviderCard from './ProviderCard.vue'

  const props = defineProps<{
    providers: readonly ProviderView[]
    catalogStates: Readonly<Record<string, ProviderCatalogState>>
    search: string
    locale: AgentLocale
  }>()
  const emit = defineEmits<{
    'update:search': [value: string]
    open: [providerId: string]
    create: []
  }>()
  const text = computed(() => getAgentCopy(props.locale))
</script>
