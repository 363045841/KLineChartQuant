<!-- 网络搜索提供商概览：搜索与共享卡片网格。 -->
<template>
  <div
    class="settings-page"
    :class="{ 'settings-overview--empty': providers.length === 0 }"
  >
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
        :locale="locale"
        @open="emit('open', $event)"
      />
    </BaseOverviewGrid>
    <p v-else class="settings-empty" role="status">{{ emptyMessage }}</p>
  </div>
</template>

<script setup lang="ts">
  import '@vue-src/components/settings/impl/settings-page.css'

  import BaseOverviewGrid from '@vue-src/components/common/card/BaseOverviewGrid.vue'
  import SearchField from '@vue-src/components/common/form/SearchField.vue'
  import { computed } from 'vue'
  import { type AgentLocale, getAgentCopy } from '../../agent-copy/index.js'
  import type { AgentWebSearchProviderSettingsView } from '../../browser-agent/web-search-provider-settings/types.js'
  import WebSearchProviderCard from './WebSearchProviderCard.vue'

  const props = defineProps<{
    providers: readonly AgentWebSearchProviderSettingsView[]
    search: string
    emptyMessage: string
    locale: AgentLocale
  }>()
  const emit = defineEmits<{
    'update:search': [value: string]
    open: [providerId: string]
  }>()
  const text = computed(() => getAgentCopy(props.locale))
</script>
