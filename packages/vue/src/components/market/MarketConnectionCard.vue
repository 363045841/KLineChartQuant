<!-- 数据源概览卡片：单个连接的标题与成员 Provider 数量。 -->
<template>
  <BaseOverviewCard class="market-connection-card" @select="emit('open', connection.id)">
    <template #leading>
      <BaseGlyph :text="connection.title" />
    </template>
    <template #title>{{ connection.title }}</template>
    <template #footer>
      <span
        class="settings-overview-count"
        :aria-label="`${connection.providers.length} 个数据源`"
      >
        <IconStack2 aria-hidden="true" />
        <span>{{ connection.providers.length }}</span>
      </span>
    </template>
  </BaseOverviewCard>
</template>

<script setup lang="ts">
  import BaseGlyph from '@vue-src/components/common/BaseGlyph.vue'
  import BaseOverviewCard from '@vue-src/components/common/card/BaseOverviewCard.vue'
  import type { MarketConnectionView } from '@vue-src/composables/market/types.js'
  import { IconStack2 } from '@vue-src/icons/index.js'

  defineProps<{ connection: MarketConnectionView }>()
  const emit = defineEmits<{ open: [connectionId: string] }>()
</script>
