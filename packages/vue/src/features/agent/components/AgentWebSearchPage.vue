<!-- 网络搜索服务凭据设置，独立于 Agent 工具启用与调试。 -->
<template>
  <div class="agent-web-search-page">
    <BaseField :label="text.exaApiKey" :hint="text.exaApiKeyHelp" v-slot="{ controlAttrs }">
      <div class="agent-web-search-page__credential">
        <BaseInput
          v-bind="controlAttrs"
          v-model="store.apiKeyDraft"
          live
          type="password"
          autocomplete="new-password"
          :placeholder="store.configured ? '••••••••' : text.exaApiKeyPlaceholder"
          :disabled="store.saving"
        />
        <BaseButton
          :disabled="store.saving || (!store.apiKeyDraft.trim() && !store.configured)"
          @click="store.save()"
        >
          {{ store.saving ? text.saving : text.save }}
        </BaseButton>
      </div>
    </BaseField>
    <p v-if="store.saveError" class="agent-web-search-page__error" role="alert">
      {{ store.saveError.message }}
    </p>
  </div>
</template>

<script setup lang="ts">
  import BaseButton from '@vue-src/components/common/button/BaseButton.vue'
  import BaseField from '@vue-src/components/common/form/BaseField.vue'
  import BaseInput from '@vue-src/components/common/form/BaseInput.vue'
  import { computed } from 'vue'
  import { type AgentLocale, getAgentCopy } from '../agent-copy/index.js'
  import type { AgentWebSearchSettingsStore } from '../browser-agent/web-search-settings/types.js'

  const props = defineProps<{ store: AgentWebSearchSettingsStore; locale: AgentLocale }>()
  const text = computed(() => getAgentCopy(props.locale))
</script>

<style scoped>
  .agent-web-search-page {
    display: grid;
    gap: var(--klc-space-8);
  }

  .agent-web-search-page__credential {
    display: flex;
    align-items: center;
    gap: var(--klc-space-8);
  }

  .agent-web-search-page__credential > :first-child {
    flex: 1;
  }

  .agent-web-search-page__error {
    margin: 0;
    color: var(--klc-color-ui-danger-text);
    font-size: var(--klc-text-12-font-size);
    overflow-wrap: anywhere;
  }
</style>
