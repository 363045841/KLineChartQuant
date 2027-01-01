<!-- Agent 运行时不可用时的占位视图：说明原因并提供重试，独立于会话时间线。 -->
<template>
  <section
    class="agent-unavailable"
    role="alert"
    tabindex="-1"
    data-focus="availability"
  >
    <IconAlertTriangle :size="16" aria-hidden="true" />
    <strong>{{ text.workspaceUnavailableTitle }}</strong>
    <p>{{ text.workspaceUnavailableBody }}</p>
    <p class="agent-unavailable__detail">{{ error.message }}</p>
    <BaseButton
      v-if="error.retryable"
      class="agent-unavailable__retry"
      variant="outline"
      size="sm"
      @click="emit('retry')"
    >
      <IconRefresh aria-hidden="true" />
      {{ text.retry }}
    </BaseButton>
  </section>
</template>

<script setup lang="ts">
  import BaseButton from '@vue-src/components/common/button/BaseButton.vue'
  import { IconAlertTriangle, IconRefresh } from '@vue-src/icons/index.js'
  import { computed } from 'vue'
  import type { AgentErrorView } from '../agent-contracts.js'
  import { type AgentLocale, getAgentCopy } from '../agent-copy/index.js'

  const props = defineProps<{ error: AgentErrorView; locale: AgentLocale }>()
  const emit = defineEmits<{ retry: [] }>()

  const text = computed(() => getAgentCopy(props.locale))
</script>

<style scoped>
  .agent-unavailable {
    display: grid;
    justify-items: center;
    align-content: center;
    gap: var(--klc-space-8, 8px);
    padding: var(--klc-space-24, 24px);
    text-align: center;
  }
  .agent-unavailable > svg {
    color: var(--klc-color-ui-danger-text);
  }
  strong {
    font-size: var(--klc-text-13-font-size, 13px);
  }
  p {
    max-width: 32ch;
    margin: 0;
    font-size: var(--klc-text-12-font-size, 12px);
    line-height: 1.5;
    color: var(--klc-color-ui-text-soft);
  }
  .agent-unavailable__detail {
    color: var(--klc-color-ui-muted);
    font-size: var(--klc-text-12-font-size, 12px);
  }
  .agent-unavailable__retry {
    margin-top: var(--klc-space-4, 4px);
    height: 30px;
    padding-inline: var(--klc-space-12, 12px);
    font-size: var(--klc-text-12-font-size, 12px);
    line-height: var(--klc-text-12-line-height, 16px);
  }
</style>
