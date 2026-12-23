<!--
  Provider 状态与能力标签：连接标题和 Provider 行共用同一份元信息结构。
  状态只由颜色圆点与文字组成，能力标签复用共享胶囊，不重复定义徽标样式。
-->
<template>
  <span class="provider-meta">
    <span class="provider-meta__status" :class="`is-${provider.status.tone}`">
      <span class="provider-meta__status-dot" aria-hidden="true" />
      {{ provider.status.label }}
    </span>
    <BaseChip v-for="badge in provider.badges" :key="badge" size="sm">
      {{ badge }}
    </BaseChip>
  </span>
</template>

<script setup lang="ts">
  import BaseChip from '@vue-src/components/common/BaseChip.vue'
  import type { MarketProviderView } from '@vue-src/composables/market/useMarketDataManagement.js'

  defineProps<{ provider: MarketProviderView }>()
</script>

<style scoped>
  .provider-meta {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--klc-space-8);
    min-width: 0;
  }

  .provider-meta__status {
    --provider-meta-dot-size: 6px;

    display: inline-flex;
    align-items: center;
    gap: var(--klc-space-4);
    color: var(--klc-color-ui-muted);
    font-size: var(--klc-text-12-font-size);
    line-height: var(--klc-text-12-line-height);
    white-space: nowrap;
  }

  .provider-meta__status-dot {
    flex: 0 0 auto;
    width: var(--provider-meta-dot-size);
    height: var(--provider-meta-dot-size);
    border-radius: var(--klc-radius-full);
    background: currentColor;
  }

  .provider-meta__status.is-online {
    color: var(--klc-color-ui-success);
  }

  .provider-meta__status.is-warning {
    color: var(--klc-color-ui-warning);
  }

  .provider-meta__status.is-offline {
    color: var(--klc-color-ui-danger);
  }
</style>
