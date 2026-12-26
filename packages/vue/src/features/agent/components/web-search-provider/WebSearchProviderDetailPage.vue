<!--
  网络搜索提供商详情：局部返回头、当前来源操作与单个凭据字段，字段在 change 边界直接提交。
  不提供独立保存按钮，错误与帮助文案由共享 BaseField 承载。
-->
<template>
  <div class="settings-page">
    <header class="settings-detail-header">
      <div class="settings-detail-header__identity">
        <BaseIconButton :label="text.back" @click="emit('back')">
          <IconArrowLeft aria-hidden="true" />
        </BaseIconButton>
        <BaseGlyph :text="provider.name" />
        <h3 class="settings-detail-header__title">{{ provider.name }}</h3>
      </div>
      <div class="settings-detail-header__actions">
        <BaseChip v-if="active" tone="success">{{ text.webSearchInUse }}</BaseChip>
        <BaseChip v-else-if="needsKey" tone="warning">{{ text.webSearchNeedsKey }}</BaseChip>
        <BaseChip v-else-if="provider.apiKeyConfigured" tone="success">
          {{ text.webSearchProviderConfigured }}
        </BaseChip>
        <BaseButton
          v-if="canSelect && usable && !active"
          size="sm"
          variant="primary"
          @click="emit('select', provider.id)"
        >
          {{ text.webSearchUse }}
        </BaseButton>
      </div>
    </header>

    <p v-if="selectionError" class="settings-form-error" role="alert">
      {{ selectionError.message }}
    </p>

    <section class="settings-group">
      <h4 class="settings-group-title">{{ text.credentialSection }}</h4>
      <BaseField :label="text.apiKey" :error="provider.error?.message">
        <template #default="{ controlAttrs }">
          <BaseInput
            v-bind="controlAttrs"
            :model-value="provider.apiKeyValue"
            type="password"
            autocomplete="new-password"
            :placeholder="apiKeyPlaceholder"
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
    </section>
  </div>
</template>

<script setup lang="ts">
  import '@vue-src/components/settings/impl/settings-detail.css'
  import '@vue-src/components/settings/impl/settings-page.css'

  import BaseChip from '@vue-src/components/common/BaseChip.vue'
  import BaseGlyph from '@vue-src/components/common/BaseGlyph.vue'
  import BaseButton from '@vue-src/components/common/button/BaseButton.vue'
  import BaseIconButton from '@vue-src/components/common/button/BaseIconButton.vue'
  import BaseField from '@vue-src/components/common/form/BaseField.vue'
  import BaseInput from '@vue-src/components/common/form/BaseInput.vue'
  import { IconArrowLeft } from '@vue-src/icons/index.js'
  import type { AgentErrorView } from '../../agent-contracts.js'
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
    selectionError: AgentErrorView | null
    locale: AgentLocale
  }>()
  const emit = defineEmits<{
    back: []
    'commit-api-key': [providerId: string, apiKey: string]
    select: [providerId: string]
  }>()
  const text = computed(() => getAgentCopy(props.locale))
  const usable = computed(() => isWebSearchProviderUsable(props.provider))
  const needsKey = computed(
    () => props.provider.apiKeyRequired && !props.provider.apiKeyConfigured,
  )
  const apiKeyPlaceholder = computed(() => {
    if (props.provider.apiKeyConfigured) return '••••••••'
    return props.provider.apiKeyRequired
      ? text.value.webSearchApiKeyRequiredPlaceholder
      : text.value.webSearchApiKeyPlaceholder
  })
</script>
