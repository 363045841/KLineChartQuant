<!-- 提供商连接状态标签，概览卡片与详情头部共用。 -->
<template>
  <span class="provider-status" :class="connected ? 'is-ready' : 'is-setup'">
    {{ connected ? text.connected : text.needsSetup }}
  </span>
</template>

<script setup lang="ts">
  import { type AgentLocale, getAgentCopy } from '@vue-src/features/agent/agent-copy/index.js'
  import { computed } from 'vue'

  const props = defineProps<{ connected: boolean; locale: AgentLocale }>()
  const text = computed(() => getAgentCopy(props.locale))
</script>

<style scoped>
  .provider-status {
    flex: 0 0 auto;
    padding: 2px 8px;
    border-radius: var(--klc-radius-full);
    font-size: var(--klc-text-11-font-size);
    line-height: var(--klc-text-11-line-height);
    white-space: nowrap;
  }

  .provider-status.is-ready {
    background: color-mix(in srgb, var(--klc-color-ui-success) 14%, transparent);
    color: var(--klc-color-ui-success);
  }

  .provider-status.is-setup {
    background: var(--klc-color-ui-hover);
    color: var(--klc-color-ui-muted);
  }
</style>
