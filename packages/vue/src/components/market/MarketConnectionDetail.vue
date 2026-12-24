<!-- 单个行情连接的二级详情：局部返回头、地址、网络代理区块与 Provider 列表。 -->
<template>
  <div class="connection-detail settings-detail-page">
    <header class="settings-detail-header">
      <div class="settings-detail-header__identity">
        <BaseIconButton label="返回数据源列表" @click="emit('back')">
          <IconArrowLeft aria-hidden="true" />
        </BaseIconButton>
        <BaseGlyph :text="connection.title" />
        <h3 class="settings-detail-header__title">{{ connection.title }}</h3>
      </div>
    </header>

    <section v-if="address" class="settings-detail-section">
      <h4 class="settings-detail-section__heading">连接</h4>
      <SettingsCard>
        <div class="settings-detail-form">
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
          <BaseField
            v-else
            label="地址"
            v-slot="{ controlAttrs }"
          >
            <output v-bind="controlAttrs" class="connection-detail__readonly">
              <code class="connection-detail__readonly-value">{{ address.value }}</code>
              <BaseChip>宿主托管</BaseChip>
            </output>
          </BaseField>
        </div>
      </SettingsCard>
    </section>

    <section v-if="connection.networkConfigurable" class="settings-detail-section">
      <h4 class="settings-detail-section__heading">网络代理</h4>
      <SettingsCard>
        <div class="settings-detail-form">
          <ConnectorNetworkEditor
            :connection-id="connection.id"
            :connection-title="connection.title"
          />
        </div>
      </SettingsCard>
    </section>

    <section class="settings-detail-section">
      <h4 class="settings-detail-section__heading">数据源</h4>
      <SettingsCard>
        <div class="settings-detail-form">
          <ul class="settings-list__items">
            <MarketProviderRow
              v-for="provider in connection.providers"
              :key="provider.id"
              :provider="provider"
              @update:enabled="emit('update-provider', provider.id, $event)"
            />
          </ul>
        </div>
      </SettingsCard>
    </section>
  </div>
</template>

<script setup lang="ts">
  import BaseChip from '@vue-src/components/common/BaseChip.vue'
  import BaseGlyph from '@vue-src/components/common/BaseGlyph.vue'
  import BaseIconButton from '@vue-src/components/common/button/BaseIconButton.vue'
  import BaseField from '@vue-src/components/common/form/BaseField.vue'
  import BaseInput from '@vue-src/components/common/form/BaseInput.vue'
  import '@vue-src/components/settings/impl/settings-detail.css'
  import '@vue-src/components/settings/impl/settings-list.css'
  import SettingsCard from '@vue-src/components/settings/impl/SettingsCard.vue'
  import type { MarketConnectionView } from '@vue-src/composables/market/types.js'
  import { IconArrowLeft } from '@vue-src/icons/index.js'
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

<style scoped>
  .connection-detail__readonly {
    display: flex;
    align-items: center;
    gap: var(--klc-space-8);
    min-width: 0;
    margin: 0;
  }

  .connection-detail__readonly-value {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    color: var(--klc-color-ui-muted);
    font-family: var(--klc-font-family-mono);
    font-size: var(--klc-text-13-font-size);
    line-height: var(--klc-text-13-line-height);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

</style>
