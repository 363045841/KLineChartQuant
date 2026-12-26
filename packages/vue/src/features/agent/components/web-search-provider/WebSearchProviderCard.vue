<!-- 网络搜索提供商概览卡片：名称、当前/凭据状态与“使用”操作，复用共享概览卡片。 -->
<template>
  <BaseOverviewCard
    class="web-search-provider-card"
    :with-actions="canSelect && usable && !active"
    @select="emit('open', provider.id)"
  >
    <template #leading>
      <BaseGlyph :text="provider.name" />
    </template>
    <template #trailing>
      <BaseChip v-if="active" tone="success">{{ text.webSearchInUse }}</BaseChip>
      <BaseChip v-else-if="needsKey" tone="warning">{{ text.webSearchNeedsKey }}</BaseChip>
    </template>
    <template #title>{{ provider.name }}</template>
    <template #footer>
      <span v-if="footer">{{ footer }}</span>
    </template>
    <template #actions>
      <BaseButton
        v-if="canSelect && usable && !active"
        size="sm"
        variant="primary"
        @click="emit('select', provider.id)"
      >
        {{ text.webSearchUse }}
      </BaseButton>
    </template>
  </BaseOverviewCard>
</template>

<script setup lang="ts">
  import BaseChip from '@vue-src/components/common/BaseChip.vue'
  import BaseGlyph from '@vue-src/components/common/BaseGlyph.vue'
  import BaseButton from '@vue-src/components/common/button/BaseButton.vue'
  import BaseOverviewCard from '@vue-src/components/common/card/BaseOverviewCard.vue'
  import { computed } from 'vue'
  import { type AgentLocale, getAgentCopy } from '../../agent-copy/index.js'
  import {
    type AgentWebSearchProviderSettingsView,
    isWebSearchProviderUsable,
  } from '../../browser-agent/web-search-provider-settings/types.js'

  const props = defineProps<{
    provider: AgentWebSearchProviderSettingsView
    active: boolean
    canSelect: boolean
    locale: AgentLocale
  }>()
  const emit = defineEmits<{ open: [providerId: string]; select: [providerId: string] }>()
  const text = computed(() => getAgentCopy(props.locale))
  const usable = computed(() => isWebSearchProviderUsable(props.provider))
  const needsKey = computed(
    () => props.provider.apiKeyRequired && !props.provider.apiKeyConfigured,
  )
  const footer = computed(() =>
    props.provider.apiKeyConfigured ? text.value.webSearchProviderConfigured : '',
  )
</script>
