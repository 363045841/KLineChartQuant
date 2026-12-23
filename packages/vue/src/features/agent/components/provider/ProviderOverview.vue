<!-- 提供商概览：搜索、添加卡片与宽松的提供商卡片网格。 -->
<template>
  <div class="provider-overview">
    <SearchField
      class="provider-overview__search"
      :model-value="search"
      :placeholder="text.providerSearchPlaceholder"
      :aria-label="text.providerSearchPlaceholder"
      @update:model-value="emit('update:search', $event)"
    />
    <div class="provider-overview__grid">
      <button
        v-if="!search.trim()"
        type="button"
        class="provider-add-card"
        @click="emit('create')"
      >
        <span class="provider-add-card__icon provider-inset-surface">
          <IconPlus aria-hidden="true" />
        </span>
        <span class="provider-add-card__title">{{ text.addProvider }}</span>
        <span class="provider-add-card__hint">{{ text.addProviderHint }}</span>
      </button>
      <ProviderCard
        v-for="provider in providers"
        :key="provider.id"
        :provider="provider"
        :model-count="providerAvailableModelCount(catalogStates[provider.id])"
        :locale="locale"
        @open="emit('open', $event)"
      />
    </div>
    <p v-if="providers.length === 0 && search.trim()" class="provider-overview__empty" role="status">
      {{ text.noProvidersMatch }}
    </p>
  </div>
</template>

<script setup lang="ts">
  import type { ProviderView } from '@vue-src/features/agent/agent-contracts.js'
  import { type AgentLocale, getAgentCopy } from '@vue-src/features/agent/agent-copy/index.js'
  import {
    providerAvailableModelCount,
    type ProviderCatalogState,
  } from '@vue-src/features/agent/browser-agent/provider-settings/types.js'
  import SearchField from '@vue-src/components/common/form/SearchField.vue'
  import { IconPlus } from '@vue-src/icons/index.js'
  import { computed } from 'vue'
  import './provider-surface.css'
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

<style scoped>
  .provider-overview {
    display: grid;
    gap: var(--klc-space-12);
    min-inline-size: 0;
    container-type: inline-size;
  }

  .provider-overview__search {
    width: 100%;
  }

  .provider-overview__grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: var(--klc-space-12);
  }

  .provider-add-card {
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: var(--klc-space-8);
    min-block-size: 158px;
    min-inline-size: 0;
    padding: var(--klc-space-16);
    border: 0;
    border-radius: var(--klc-radius-md);
    background: var(--klc-color-ui-card);
    color: var(--klc-color-ui-text);
    font: inherit;
    text-align: center;
    cursor: pointer;
    transition: background-color var(--klc-motion-dur-fast) var(--klc-motion-ease-standard);
  }

  .provider-add-card:hover {
    background: var(--klc-color-ui-hover);
  }

  .provider-add-card:focus-visible {
    outline: 2px solid var(--klc-color-ui-focus);
    outline-offset: -2px;
  }

  .provider-add-card__icon {
    display: inline-grid;
    place-items: center;
    width: 36px;
    height: 36px;
    border-radius: 10px;
  }

  .provider-add-card__icon svg {
    width: 18px;
    height: 18px;
  }

  .provider-add-card__title {
    font-size: var(--klc-text-14-font-size);
    font-weight: var(--klc-font-weight-brand);
    line-height: var(--klc-text-14-line-height);
  }

  .provider-add-card__hint {
    color: var(--klc-color-ui-muted);
    font-size: var(--klc-text-12-font-size);
    line-height: var(--klc-text-12-line-height);
  }

  .provider-overview__empty {
    margin: 0;
    padding-block: var(--klc-space-16);
    color: var(--klc-color-ui-muted);
    font-size: var(--klc-text-12-font-size);
    text-align: center;
  }

  @container (max-width: 620px) {
    .provider-overview__grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  @container (max-width: 380px) {
    .provider-overview__grid {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
