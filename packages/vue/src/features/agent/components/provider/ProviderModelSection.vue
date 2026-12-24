<!-- 提供商模型区：目录搜索、刷新、模型启用开关与离线标记。 -->
<template>
  <div class="settings-list">
    <SearchField
      v-model="search"
      :placeholder="text.modelSearchPlaceholder"
      :aria-label="text.modelSearchPlaceholder"
    >
      <template #actions>
        <BaseIconButton
          :label="text.refreshModels"
          :disabled="refreshDisabled"
          @click="emit('refresh')"
        >
          <IconRefresh :class="{ 'klc-spin': loading }" aria-hidden="true" />
        </BaseIconButton>
      </template>
    </SearchField>
    <p v-if="catalogError" class="settings-list__error" role="alert">
      {{ catalogError.message }}
    </p>
    <p v-if="modelsError" class="settings-list__error" role="alert">
      {{ modelsError.message }}
    </p>
    <p v-if="rows.length === 0" class="settings-list__empty" role="status">
      {{ search.trim() ? text.noModelsMatch : text.noModels }}
    </p>
    <ul v-else class="settings-list__items">
      <ProviderModelRow
        v-for="row in rows"
        :key="row.model.id"
        :model="row.model"
        :enabled="row.enabled"
        :offline="row.offline"
        :busy="busyKeys.has(providerModelBusyKey(provider.id, row.model.id))"
        :locale="locale"
        @toggle="emit('toggle', row.model, $event)"
      />
    </ul>
  </div>
</template>

<script setup lang="ts">
  import type {
    AgentErrorView,
    ProviderCatalogView,
    ProviderModelView,
    ProviderView,
  } from '@vue-src/features/agent/agent-contracts.js'
  import { type AgentLocale, getAgentCopy } from '@vue-src/features/agent/agent-copy/index.js'
  import {
    type ProviderCatalogState,
    providerModelBusyKey,
  } from '@vue-src/features/agent/browser-agent/provider-settings/types.js'
  import '@vue-src/components/settings/impl/settings-list.css'
  import BaseIconButton from '@vue-src/components/common/button/BaseIconButton.vue'
  import SearchField from '@vue-src/components/common/form/SearchField.vue'
  import { IconRefresh } from '@vue-src/icons/index.js'
  import { computed } from 'vue'
  import { useProviderModels } from './impl/useProviderModels.js'
  import ProviderModelRow from './ProviderModelRow.vue'

  const props = defineProps<{
    provider: ProviderView
    catalogState: ProviderCatalogState | null
    busyKeys: ReadonlySet<string>
    modelsError: AgentErrorView | null
    locale: AgentLocale
  }>()
  const emit = defineEmits<{
    refresh: []
    toggle: [model: ProviderModelView, enabled: boolean]
  }>()
  const text = computed(() => getAgentCopy(props.locale))
  const catalog = computed<ProviderCatalogView | null>(() =>
    props.catalogState?.phase === 'ready' ? props.catalogState.catalog : null,
  )
  const loading = computed(() => props.catalogState?.phase === 'loading')
  const catalogError = computed(() =>
    props.catalogState?.phase === 'error' ? props.catalogState.error : null,
  )
  const refreshDisabled = computed(() => loading.value || !props.provider.connection)
  const { search, rows } = useProviderModels(
    () => props.provider,
    () => catalog.value,
  )
</script>


