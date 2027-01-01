<!-- 提供商概览：搜索、添加卡片、活跃网格与底部已停用列表。 -->
<template>
  <div class="settings-page">
    <SearchField
      class="settings-overview__search"
      :model-value="search"
      :placeholder="text.providerSearchPlaceholder"
      :aria-label="text.providerSearchPlaceholder"
      @update:model-value="emit('update:search', $event)"
    />
    <p v-if="error" class="settings-form-error" role="alert">{{ error.message }}</p>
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
        :model-count="provider.models.length"
        :locale="locale"
        @open="emit('open', $event)"
      />
    </BaseOverviewGrid>
    <SettingsPageState v-else role="status">
      {{ text.noProvidersMatch }}
    </SettingsPageState>
    <section v-if="disabledProviders.length > 0" class="settings-group">
      <h4 class="settings-group-title">{{ text.disabledProviders }}</h4>
      <ul class="settings-list__items">
        <li
          v-for="provider in disabledProviders"
          :key="provider.id"
          class="settings-list__row"
          :title="provider.name"
        >
          <span class="settings-list__identity">
            <span class="settings-list__title">{{ provider.name }}</span>
          </span>
          <span class="settings-list__details">
            <BaseChip :title="text.models" :aria-label="`${text.models}: ${provider.models.length}`">
              <IconStack2 aria-hidden="true" />
              <span>{{ provider.models.length }}</span>
            </BaseChip>
            <BaseChipButton
              :disabled="providerBusy"
              @click="emit('enable', provider.id)"
            >
              {{ text.enableProvider }}
            </BaseChipButton>
          </span>
        </li>
      </ul>
    </section>
  </div>
</template>

<script setup lang="ts">
  import '@vue-src/components/settings/impl/settings-page.css'
  import '@vue-src/components/settings/impl/settings-list.css'
  import SettingsPageState from '@vue-src/components/settings/impl/SettingsPageState.vue'
  import BaseChip from '@vue-src/components/common/BaseChip.vue'
  import BaseChipButton from '@vue-src/components/common/button/BaseChipButton.vue'
  import BaseOverviewGrid from '@vue-src/components/common/card/BaseOverviewGrid.vue'
  import SearchField from '@vue-src/components/common/form/SearchField.vue'
  import type { AgentErrorView, ProviderView } from '@vue-src/features/agent/agent-contracts.js'
  import { type AgentLocale, getAgentCopy } from '@vue-src/features/agent/agent-copy/index.js'
  import { IconStack2 } from '@vue-src/icons/index.js'
  import { computed } from 'vue'
  import ProviderAddCard from './ProviderAddCard.vue'
  import ProviderCard from './ProviderCard.vue'

  const props = defineProps<{
    providerBusy: boolean
    providers: readonly ProviderView[]
    disabledProviders: readonly ProviderView[]
    error?: AgentErrorView | null
    search: string
    locale: AgentLocale
  }>()
  const emit = defineEmits<{
    'update:search': [value: string]
    open: [providerId: string]
    enable: [providerId: string]
    create: []
  }>()
  const text = computed(() => getAgentCopy(props.locale))
</script>
