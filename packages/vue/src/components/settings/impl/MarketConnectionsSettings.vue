<!-- 数据源设置页：概览选择连接，详情页承载该连接的连接与 Provider 配置。 -->
<template>
  <MarketConnectionsOverview
    v-if="view.kind === 'overview'"
    :connections="filteredConnections"
    :search="searchQuery"
    :empty-message="emptyMessage"
    :refreshing="refreshing"
    @update:search="searchQuery = $event"
    @refresh="refresh"
    @open="openConnection"
  >
    <template v-if="$slots['source-management']" #source-management>
      <slot name="source-management" />
    </template>
  </MarketConnectionsOverview>
  <MarketConnectionDetail
    v-else-if="selectedConnection"
    :connection="selectedConnection"
    @back="openOverview"
    @commit-address="commitAddress"
    @update-provider="setProviderEnabled"
  />
</template>

<script setup lang="ts">
  import MarketConnectionDetail from '@vue-src/components/market/MarketConnectionDetail.vue'
  import MarketConnectionsOverview from '@vue-src/components/market/MarketConnectionsOverview.vue'
  import { useMarketConnectionsPage } from '@vue-src/composables/market/useMarketConnectionsPage.js'
  import { useMarketDataManagement } from '@vue-src/composables/market/useMarketDataManagement.js'
  import { onMounted } from 'vue'

  const { connections, refreshing, refresh, commitAddress, setProviderEnabled } =
    useMarketDataManagement()
  const {
    view,
    searchQuery,
    filteredConnections,
    selectedConnection,
    emptyMessage,
    openConnection,
    openOverview,
  } = useMarketConnectionsPage(connections)
  onMounted(refresh)
</script>
