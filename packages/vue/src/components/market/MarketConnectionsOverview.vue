<!-- 数据源概览页：搜索连接卡片并提供刷新与宿主管理入口。 -->
<template>
  <div class="market-connections-overview">
    <SearchField
      class="market-connections-overview__search"
      :model-value="search"
      placeholder="搜索数据源"
      aria-label="搜索数据源"
      @update:model-value="emit('update:search', $event)"
    >
      <template #actions>
        <BaseIconButton label="刷新数据源状态" :disabled="refreshing" @click="emit('refresh')">
          <IconRefresh :class="{ 'klc-spin': refreshing }" aria-hidden="true" />
        </BaseIconButton>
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
    <p v-else class="market-connections-overview__empty" role="status">{{ emptyMessage }}</p>
  </div>
</template>

<script setup lang="ts">
  import BaseIconButton from '@vue-src/components/common/button/BaseIconButton.vue'
  import BaseOverviewGrid from '@vue-src/components/common/card/BaseOverviewGrid.vue'
  import SearchField from '@vue-src/components/common/form/SearchField.vue'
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

<style scoped>
  .market-connections-overview {
    display: grid;
    gap: var(--klc-space-12);
    min-inline-size: 0;
  }

  .market-connections-overview__search {
    width: 100%;
  }

  .market-connections-overview__empty {
    margin: 0;
    padding-block: var(--klc-space-16);
    color: var(--klc-color-ui-muted);
    font-size: var(--klc-text-12-font-size);
    text-align: center;
  }
</style>
