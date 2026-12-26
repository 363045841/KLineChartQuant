<!-- 提供商模型区：目录搜索、刷新与离线标记；所有模型均可用。 -->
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
    <p v-if="catalogError" class="settings-form-error" role="alert">
      {{ catalogError.message }}
    </p>
    <p v-if="modelsError" class="settings-form-error" role="alert">
      {{ modelsError.message }}
    </p>
    <p v-if="rows.length === 0" class="settings-empty" role="status">
      {{ search.trim() ? text.noModelsMatch : text.noModels }}
    </p>
    <ul v-else class="settings-list__items">
      <ProviderModelRow
        v-for="row in rows"
        :key="row.model.id"
        :model="row.model"
        :enabled="row.enabled"
        :offline="row.offline"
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
  import type { ProviderCatalogState } from '@vue-src/features/agent/browser-agent/provider-settings/types.js'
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
