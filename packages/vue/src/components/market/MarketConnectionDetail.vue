<!-- 单个行情连接的二级详情：局部返回头、地址、网络代理区块与 Provider 列表。 -->
<template>
  <div class="connection-detail settings-page">
    <SettingsDetailHeader
      :title="connection.title"
      :glyph-text="connection.title"
      back-label="返回数据源列表"
      @back="emit('back')"
    />

    <section v-if="address" class="settings-group">
      <h4 class="settings-group-title">连接</h4>
      <BaseField
        v-if="address.kind === 'editable'"
        label="地址"
        :error="address.error"
        v-slot="{ controlAttrs }"
      >
        <BaseInput
          v-bind="controlAttrs"
          :model-value="address.value"
          type="url"
          autocomplete="off"
          spellcheck="false"
          :placeholder="address.placeholder"
          @update:model-value="onAddressCommit"
        />
      </BaseField>
      <BaseField v-else label="地址" v-slot="{ controlAttrs }">
        <output v-bind="controlAttrs" class="settings-readonly">
          <code class="settings-readonly__value">{{ address.value }}</code>
          <BaseChip>宿主托管</BaseChip>
        </output>
      </BaseField>
    </section>

    <section v-if="connection.networkConfigurable" class="settings-group">
      <h4 class="settings-group-title">网络代理</h4>
      <ConnectorNetworkEditor
        :connection-id="connection.id"
        :connection-title="connection.title"
      />
    </section>

    <section class="settings-group">
      <h4 class="settings-group-title">数据源</h4>
      <ul class="settings-list__items">
        <MarketProviderRow
          v-for="provider in connection.providers"
          :key="provider.id"
          :provider="provider"
          @update:enabled="emit('update-provider', provider.id, $event)"
        />
      </ul>
    </section>
  </div>
</template>

<script setup lang="ts">
  import BaseChip from '@vue-src/components/common/BaseChip.vue'
  import BaseField from '@vue-src/components/common/form/BaseField.vue'
  import BaseInput from '@vue-src/components/common/form/BaseInput.vue'
  import SettingsDetailHeader from '@vue-src/components/settings/impl/SettingsDetailHeader.vue'
  import '@vue-src/components/settings/impl/settings-list.css'
  import '@vue-src/components/settings/impl/settings-page.css'
  import type { MarketConnectionView } from '@vue-src/composables/market/types.js'
  import { computed } from 'vue'
  import ConnectorNetworkEditor from './ConnectorNetworkEditor.vue'
  import MarketProviderRow from './MarketProviderRow.vue'

  const props = defineProps<{ connection: MarketConnectionView }>()
  const emit = defineEmits<{
    back: []
    'commit-address': [connectionId: string, value: string]
    'update-provider': [providerId: string, enabled: boolean]
  }>()

  const address = computed(() => props.connection.address)

  /** 输入框在 change 边界提交连接地址。 */
  function onAddressCommit(value: string): void {
    emit('commit-address', props.connection.id, value)
  }
</script>
