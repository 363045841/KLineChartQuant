<!-- 提供商概览卡片：名称、连接状态、可用模型数量。 -->
<template>
  <BaseOverviewCard class="provider-card" @select="emit('open', provider.id)">
    <template #leading>
      <BaseGlyph :text="provider.name" />
    </template>
    <template #trailing>
      <BaseChip :tone="connected ? 'success' : 'neutral'">
        {{ connected ? text.connected : text.needsSetup }}
      </BaseChip>
    </template>
    <template #title>{{ provider.name }}</template>
    <template #footer>
      <span
        class="provider-card__models"
        :aria-label="`${text.models}: ${modelCount ?? '—'}`"
      >
        <IconStack2 aria-hidden="true" />
        <span>{{ modelCount ?? '—' }}</span>
      </span>
    </template>
  </BaseOverviewCard>
</template>

<script setup lang="ts">
  import BaseChip from '@vue-src/components/common/BaseChip.vue'
  import BaseGlyph from '@vue-src/components/common/BaseGlyph.vue'
  import BaseOverviewCard from '@vue-src/components/common/card/BaseOverviewCard.vue'
  import type { ProviderView } from '@vue-src/features/agent/agent-contracts.js'
  import { type AgentLocale, getAgentCopy } from '@vue-src/features/agent/agent-copy/index.js'
  import { isProviderConnected } from '@vue-src/features/agent/browser-agent/provider-settings/types.js'
  import { IconStack2 } from '@vue-src/icons/index.js'
  import { computed } from 'vue'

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
