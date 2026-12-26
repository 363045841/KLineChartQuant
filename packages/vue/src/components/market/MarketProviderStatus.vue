<!-- Provider 健康状态：颜色圆点与文字组成，离线/警告/在线只由语义色调区分。 -->
<template>
  <span class="provider-status" :class="`is-${status.tone}`">
    <span class="provider-status__dot" aria-hidden="true" />
    {{ status.label }}
  </span>
</template>

<script setup lang="ts">
  import type { MarketProviderStatus as MarketProviderStatusView } from '@vue-src/composables/market/types.js'

  defineProps<{ status: MarketProviderStatusView }>()
</script>

<style scoped>
  .provider-status {
    --provider-status-dot-size: calc(var(--klc-space-4) + var(--klc-space-2));

    display: inline-flex;
    align-items: center;
    gap: var(--klc-space-4);
    color: var(--klc-color-ui-muted);
    font-size: var(--klc-text-12-font-size);
    line-height: var(--klc-text-12-line-height);
    white-space: nowrap;
  }

  .provider-status__dot {
    flex: 0 0 auto;
    inline-size: var(--provider-status-dot-size);
    block-size: var(--provider-status-dot-size);
    border-radius: var(--klc-radius-full);
    background: currentColor;
  }

  .provider-status.is-online {
    color: var(--klc-color-ui-success);
  }

  .provider-status.is-warning {
    color: var(--klc-color-ui-warning);
  }

  .provider-status.is-offline {
    color: var(--klc-color-ui-danger);
  }
</style>
