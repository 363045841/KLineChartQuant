<!-- 连接内的单个 Provider 行：与模型列表共用同一套行布局。 -->
<template>
  <li class="settings-list__row">
    <span class="settings-list__identity" :title="provider.description || undefined">
      <span class="settings-list__title">{{ provider.name }}</span>
    </span>
    <span class="settings-list__details">
      <MarketProviderMeta :provider="provider" />
      <ToggleSwitch
        size="compact"
        :model-value="provider.enabled"
        :label="`${provider.name} 启用`"
        @update:model-value="emit('update:enabled', $event)"
      />
    </span>
  </li>
</template>

<script setup lang="ts">
  import '@vue-src/components/settings/impl/settings-list.css'

  import ToggleSwitch from '@vue-src/components/common/form/ToggleSwitch.vue'
  import type { MarketProviderView } from '@vue-src/composables/market/types.js'
  import MarketProviderMeta from './MarketProviderMeta.vue'

  defineProps<{ provider: MarketProviderView }>()

  const emit = defineEmits<{
    'update:enabled': [value: boolean]
  }>()
</script>
