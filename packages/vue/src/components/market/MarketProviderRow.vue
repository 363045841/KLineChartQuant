<!--
  共用连接内的单个 Provider 行：主体列展示名称与元信息，开关固定在尾部控件列。
  单 Provider 连接不会渲染本行，Provider 身份直接由连接区标题承担。
-->
<template>
  <MarketDataRow class="market-provider">
    <div class="market-provider__identity" :title="provider.description || undefined">
      <span class="market-provider__name">{{ provider.name }}</span>
      <MarketProviderMeta :provider="provider" />
    </div>

    <template #trailing>
      <ToggleSwitch
        size="compact"
        :model-value="provider.enabled"
        :label="`${provider.name} 启用`"
        @update:model-value="emit('update:enabled', $event)"
      />
    </template>
  </MarketDataRow>
</template>

<script setup lang="ts">
  import ToggleSwitch from '@vue-src/components/common/form/ToggleSwitch.vue'
  import type { MarketProviderView } from '@vue-src/composables/market/useMarketDataManagement.js'
  import MarketDataRow from './MarketDataRow.vue'
  import MarketProviderMeta from './MarketProviderMeta.vue'

  defineProps<{ provider: MarketProviderView }>()

  const emit = defineEmits<{
    'update:enabled': [value: boolean]
  }>()
</script>

<style scoped>
  .market-provider {
    transition: background-color var(--klc-motion-dur-fast) var(--klc-motion-ease-standard);
  }

  .market-provider:hover,
  .market-provider:focus-within {
    background: var(--klc-color-ui-hover);
  }

  .market-provider__identity {
    display: flex;
    flex-direction: column;
    gap: var(--klc-space-4);
    min-width: 0;
  }

  .market-provider__name {
    overflow: hidden;
    color: var(--klc-color-ui-text);
    font-size: var(--klc-text-13-font-size);
    font-weight: var(--klc-font-weight-ui);
    line-height: var(--klc-text-13-line-height);
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>
