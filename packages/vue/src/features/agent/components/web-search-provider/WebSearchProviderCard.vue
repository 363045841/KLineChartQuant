<!-- 网络搜索提供商概览卡片：名称与 API Key 配置状态，复用共享概览卡片。 -->
<template>
  <BaseOverviewCard class="web-search-provider-card" @select="emit('open', provider.id)">
    <template #leading>
      <BaseGlyph :text="provider.name" />
    </template>
    <template #trailing>
      <BaseChip :tone="provider.apiKeyConfigured ? 'success' : 'neutral'">
        {{ provider.apiKeyConfigured ? text.webSearchProviderConfigured : text.webSearchProviderNotConfigured }}
      </BaseChip>
    </template>
    <template #title>{{ provider.name }}</template>
  </BaseOverviewCard>
</template>

<script setup lang="ts">
  import BaseChip from '@vue-src/components/common/BaseChip.vue'
  import BaseGlyph from '@vue-src/components/common/BaseGlyph.vue'
  import BaseOverviewCard from '@vue-src/components/common/card/BaseOverviewCard.vue'
  import { computed } from 'vue'
  import { type AgentLocale, getAgentCopy } from '../../agent-copy/index.js'
  import type { AgentWebSearchProviderSettingsView } from '../../browser-agent/web-search-provider-settings/types.js'

  const props = defineProps<{
    provider: AgentWebSearchProviderSettingsView
    locale: AgentLocale
  }>()
  const emit = defineEmits<{ open: [providerId: string] }>()
  const text = computed(() => getAgentCopy(props.locale))
</script>
