<!-- 提供商概览卡片：名称、连接状态、可用模型数量。 -->
<template>
  <button type="button" class="provider-card" @click="emit('open', provider.id)">
    <span class="provider-card__top">
      <ProviderGlyph :name="provider.name" />
      <ProviderStatusPill :connected="connected" :locale="locale" />
    </span>
    <span class="provider-card__name">{{ provider.name }}</span>
    <span class="provider-card__footer">
      <span
        class="provider-card__models"
        :aria-label="`${text.models}: ${modelCount ?? '—'}`"
      >
        <IconStack2 aria-hidden="true" />
        <span>{{ modelCount ?? '—' }}</span>
      </span>
    </span>
  </button>
</template>

<script setup lang="ts">
  import type { ProviderView } from '@vue-src/features/agent/agent-contracts.js'
  import { type AgentLocale, getAgentCopy } from '@vue-src/features/agent/agent-copy/index.js'
  import { isProviderConnected } from '@vue-src/features/agent/browser-agent/provider-settings/types.js'
  import { IconStack2 } from '@vue-src/icons/index.js'
  import { computed } from 'vue'
  import ProviderGlyph from './ProviderGlyph.vue'
  import ProviderStatusPill from './ProviderStatusPill.vue'

  const props = defineProps<{
    provider: ProviderView
    modelCount: number | null
    locale: AgentLocale
  }>()
  const emit = defineEmits<{ open: [providerId: string] }>()
  const text = computed(() => getAgentCopy(props.locale))
  const connected = computed(() => isProviderConnected(props.provider))
</script>

<style scoped>
  .provider-card {
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    align-items: stretch;
    min-block-size: 158px;
    min-inline-size: 0;
    padding: var(--klc-space-16);
    border: 0;
    border-radius: var(--klc-radius-md);
    background: var(--klc-color-ui-card);
    color: var(--klc-color-ui-text);
    font: inherit;
    text-align: start;
    cursor: pointer;
    transition: background-color var(--klc-motion-dur-fast) var(--klc-motion-ease-standard);
  }

  .provider-card:hover {
    background: var(--klc-color-ui-hover);
  }

  .provider-card:focus-visible {
    outline: 2px solid var(--klc-color-ui-focus);
    outline-offset: -2px;
  }

  .provider-card__top {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: var(--klc-space-8);
  }

  .provider-card__name {
    margin-block-start: var(--klc-space-12);
    overflow: hidden;
    font-size: var(--klc-text-14-font-size);
    font-weight: var(--klc-font-weight-brand);
    line-height: var(--klc-text-14-line-height);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .provider-card__footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--klc-space-8);
    margin-block-start: auto;
    padding-block-start: var(--klc-space-12);
    color: var(--klc-color-ui-muted);
    font-size: var(--klc-text-12-font-size);
    line-height: var(--klc-text-12-line-height);
  }

  .provider-card__models {
    display: inline-flex;
    align-items: center;
    gap: var(--klc-space-4);
  }

  .provider-card__models svg {
    width: 14px;
    height: 14px;
    opacity: 0.75;
  }
</style>
