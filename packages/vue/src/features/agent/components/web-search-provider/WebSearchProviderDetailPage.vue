<!--
  网络搜索提供商详情：局部返回头与单个凭据字段，字段在 change 边界直接提交。
  不提供独立保存按钮，错误与帮助文案由共享 BaseField 承载。
-->
<template>
  <div class="web-search-provider-detail settings-detail-page">
    <header class="settings-detail-header">
      <div class="settings-detail-header__identity">
        <BaseIconButton :label="text.back" @click="emit('back')">
          <IconArrowLeft aria-hidden="true" />
        </BaseIconButton>
        <BaseGlyph :text="provider.name" />
        <h3 class="settings-detail-header__title">{{ provider.name }}</h3>
        <BaseChip :tone="provider.apiKeyConfigured ? 'success' : 'neutral'">
          {{ provider.apiKeyConfigured ? text.webSearchProviderConfigured : text.webSearchProviderNotConfigured }}
        </BaseChip>
      </div>
    </header>

    <SettingsCard>
      <div class="settings-detail-form">
        <BaseField
          :label="text.apiKey"
          :hint="text.webSearchApiKeyHelp"
          :error="provider.error?.message"
        >
          <template #default="{ controlAttrs }">
            <BaseInput
              v-bind="controlAttrs"
              :model-value="provider.apiKeyValue"
              type="password"
              autocomplete="new-password"
              :placeholder="provider.apiKeyConfigured ? '••••••••' : text.webSearchApiKeyPlaceholder"
              :disabled="provider.committing"
              @update:model-value="emit('commit-api-key', provider.id, $event)"
            />
          </template>
          <template #label-action>
            <a
              class="settings-detail-link"
              :href="provider.apiKeyUrl"
              target="_blank"
              rel="noopener noreferrer"
            >{{ provider.apiKeyUrl }}</a>
          </template>
        </BaseField>
      </div>
    </SettingsCard>
  </div>
</template>

<script setup lang="ts">
  import '@vue-src/components/settings/impl/settings-detail.css'

  import BaseChip from '@vue-src/components/common/BaseChip.vue'
  import BaseGlyph from '@vue-src/components/common/BaseGlyph.vue'
  import BaseIconButton from '@vue-src/components/common/button/BaseIconButton.vue'
  import BaseField from '@vue-src/components/common/form/BaseField.vue'
  import BaseInput from '@vue-src/components/common/form/BaseInput.vue'
  import SettingsCard from '@vue-src/components/settings/impl/SettingsCard.vue'
  import { IconArrowLeft } from '@vue-src/icons/index.js'
  import { computed } from 'vue'
  import { type AgentLocale, getAgentCopy } from '../../agent-copy/index.js'
  import type { AgentWebSearchProviderSettingsView } from '../../browser-agent/web-search-provider-settings/types.js'

  const props = defineProps<{
    provider: AgentWebSearchProviderSettingsView
    locale: AgentLocale
  }>()
  const emit = defineEmits<{
    back: []
    'commit-api-key': [providerId: string, apiKey: string]
  }>()
  const text = computed(() => getAgentCopy(props.locale))
</script>
