<!-- 行情连接设置，页面直接使用宿主行情实例。 -->
<template>
  <div class="market-connections">
    <div class="market-connections__toolbar">
      <SearchField v-model="searchQuery" placeholder="搜索数据源" aria-label="搜索数据源" />
      <BaseIconButton label="刷新数据源状态" :disabled="refreshing" @click="refresh">
        <IconRefresh :class="{ 'klc-spin': refreshing }" aria-hidden="true" />
      </BaseIconButton>
      <slot name="source-management" />
    </div>
    <p v-if="filteredConnections.length === 0" class="market-connections__empty" role="status">
      {{ connections.length ? '没有匹配的数据源' : '暂无可用数据源' }}
    </p>
    <MarketConnectionSection
      v-for="connection in filteredConnections"
      :key="connection.id"
      :connection="connection"
      @commit-address="commitAddress"
      @update-provider="setProviderEnabled"
    />
  </div>
</template>

<script setup lang="ts">
  import BaseIconButton from '@vue-src/components/common/button/BaseIconButton.vue'
  import SearchField from '@vue-src/components/common/form/SearchField.vue'
  import MarketConnectionSection from '@vue-src/components/market/MarketConnectionSection.vue'
  import { useMarketDataManagement } from '@vue-src/composables/market/useMarketDataManagement.js'
  import { IconRefresh } from '@vue-src/icons/index.js'
  import { onMounted } from 'vue'

  const { connections, filteredConnections, searchQuery, refreshing, refresh, commitAddress, setProviderEnabled } =
    useMarketDataManagement()
  onMounted(refresh)
</script>

<style scoped>
  .market-connections {
    display: grid;
    gap: var(--klc-space-12);
  }

  .market-connections__toolbar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--klc-space-8);
  }

  .market-connections__toolbar > :first-child {
    flex: 1 1 140px;
  }

  .market-connections__empty {
    margin: 0;
    padding: var(--klc-space-24) 0;
    color: var(--klc-color-ui-muted);
  }
</style>
