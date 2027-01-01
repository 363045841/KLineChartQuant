<!-- 数据源概览页：搜索连接卡片并提供刷新与宿主管理入口。 -->
<template>
  <div class="settings-page market-connections-overview">
    <SearchField
      class="settings-overview__search"
      :model-value="search"
      placeholder="搜索数据源"
      aria-label="搜索数据源"
      @update:model-value="emit('update:search', $event)"
    >
      <template #actions>
        <BaseButton
          variant="ghost"
          size="icon-xs"
          :aria-label="'刷新数据源状态'"
          :disabled="refreshing"
          @click="emit('refresh')"
        >
          <IconRefresh :class="{ 'klc-spin': refreshing }" aria-hidden="true" />
        </BaseButton>
        <slot name="source-management" />
      </template>
    </SearchField>

    <BaseOverviewGrid v-if="connections.length > 0">
      <MarketConnectionCard
        v-for="connection in connections"
        :key="connection.id"
        :connection="connection"
        @open="emit('open', $event)"
      />
    </BaseOverviewGrid>
    <SettingsPageState v-else role="status">{{ emptyMessage }}</SettingsPageState>
  </div>
</template>

<script setup lang="ts">
  import '@vue-src/components/settings/impl/settings-page.css'
  import BaseButton from '@vue-src/components/common/button/BaseButton.vue'
  import BaseOverviewGrid from '@vue-src/components/common/card/BaseOverviewGrid.vue'
  import SearchField from '@vue-src/components/common/form/SearchField.vue'
  import SettingsPageState from '@vue-src/components/settings/impl/SettingsPageState.vue'
  import type { MarketConnectionView } from '@vue-src/composables/market/types.js'
  import { IconRefresh } from '@vue-src/icons/index.js'
  import MarketConnectionCard from './MarketConnectionCard.vue'

  defineProps<{
    connections: readonly MarketConnectionView[]
    search: string
    emptyMessage: string
    refreshing: boolean
  }>()

  const emit = defineEmits<{
    'update:search': [value: string]
    refresh: []
    open: [connectionId: string]
  }>()
</script>
