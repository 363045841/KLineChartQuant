<!-- 网络搜索服务凭据设置，独立于 Agent 工具启用与调试。 -->
<template>
  <div class="agent-web-search-page">
    <BaseField :label="text.exaApiKey" :hint="text.exaApiKeyHelp" v-slot="{ controlAttrs }">
      <div class="agent-web-search-page__credential">
        <BaseInput
          v-bind="controlAttrs"
          v-model="store.exaApiKey"
          live
          type="password"
          autocomplete="new-password"
          :placeholder="store.snapshot?.exaConfigured ? '••••••••' : text.exaApiKeyPlaceholder"
        />
        <BaseButton
          :disabled="!store.exaApiKey.trim() && !store.snapshot?.exaConfigured"
          @click="store.saveExaKey()"
        >
          {{ text.save }}
        </BaseButton>
      </div>
    </BaseField>
  </div>
</template>

<script setup lang="ts">
  import BaseButton from '@vue-src/components/common/button/BaseButton.vue'
  import BaseField from '@vue-src/components/common/form/BaseField.vue'
  import BaseInput from '@vue-src/components/common/form/BaseInput.vue'
  import { computed } from 'vue'
  import { type AgentLocale, getAgentCopy } from '../agent-copy/index.js'
  import type { AgentProviderSettingsStore } from '../browser-agent/provider-settings/types.js'

  const props = defineProps<{ store: AgentProviderSettingsStore; locale: AgentLocale }>()
  const text = computed(() => getAgentCopy(props.locale))
</script>

<style scoped>
  .agent-web-search-page__credential {
    display: flex;
    align-items: center;
    gap: var(--klc-space-8);
  }

  .agent-web-search-page__credential > :first-child {
    flex: 1;
  }
</style>
