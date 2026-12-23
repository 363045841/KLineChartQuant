<!-- 提供商模型区：目录搜索、刷新、模型启用开关与离线标记。 -->
<template>
  <div class="provider-models">
    <div class="provider-models__toolbar">
      <SearchField
        v-model="search"
        :placeholder="text.modelSearchPlaceholder"
        :aria-label="text.modelSearchPlaceholder"
      />
      <BaseIconButton
        :label="text.refreshModels"
        :disabled="refreshDisabled"
        @click="emit('refresh')"
      >
        <IconRefresh :class="{ 'klc-spin': loading }" aria-hidden="true" />
      </BaseIconButton>
    </div>
    <p v-if="catalogError" class="provider-models__error" role="alert">
      {{ catalogError.message }}
    </p>
    <p v-if="modelsError" class="provider-models__error" role="alert">
      {{ modelsError.message }}
    </p>
    <p v-if="rows.length === 0" class="provider-models__empty" role="status">
      {{ search.trim() ? text.noModelsMatch : text.noModels }}
    </p>
    <ul v-else class="provider-models__list">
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

<style scoped>
  .provider-models {
    display: grid;
    gap: var(--klc-space-8);
    min-inline-size: 0;
  }

  .provider-models__toolbar {
    display: flex;
    align-items: center;
    gap: var(--klc-space-8);
  }

  .provider-models__toolbar > :first-child {
    flex: 1 1 auto;
  }

  .provider-models__list {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .provider-models__empty {
    margin: 0;
    padding-block: var(--klc-space-8);
    color: var(--klc-color-ui-muted);
    font-size: var(--klc-text-12-font-size);
  }

  .provider-models__error {
    margin: 0;
    color: var(--klc-color-ui-danger-text);
    font-size: var(--klc-text-12-font-size);
    overflow-wrap: anywhere;
  }
</style>
