<!-- 连接内的单个 Provider 行：勾选前置，能力紧随名称，健康状态靠最右。 -->
<template>
  <li class="settings-list__row">
    <BaseCheckbox
      class="settings-list__check"
      :model-value="provider.enabled"
      :aria-label="`${provider.name} 启用`"
      @update:model-value="emit('update:enabled', $event)"
    >
      <span class="settings-list__title-row" :title="provider.description || undefined">
        <span class="settings-list__title">{{ provider.name }}</span>
        <MarketProviderCapabilities :badges="provider.badges" />
      </span>
    </BaseCheckbox>
    <span class="settings-list__details">
      <MarketProviderStatus :status="provider.status" />
    </span>
  </li>
</template>

<script setup lang="ts">
  import '@vue-src/components/settings/impl/settings-list.css'

  import BaseCheckbox from '@vue-src/components/common/form/BaseCheckbox.vue'
  import type { MarketProviderView } from '@vue-src/composables/market/types.js'
  import MarketProviderCapabilities from './MarketProviderCapabilities.vue'
  import MarketProviderStatus from './MarketProviderStatus.vue'

  defineProps<{ provider: MarketProviderView }>()

  const emit = defineEmits<{
    'update:enabled': [value: boolean]
  }>()
</script>
