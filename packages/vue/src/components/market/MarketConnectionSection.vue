<!--
  单个行情连接区：连接标题建立一级层级，字段按标签在上、控件在下排布，代理配置以折叠行呈现。
  单 Provider 连接的标题直接承担身份与开关；共用连接才在“数据源”组内列出 Provider 行。
-->
<template>
  <section class="connection" :aria-labelledby="titleId">
    <header v-if="singleProvider" class="connection__header">
      <div class="connection__identity">
        <h3 :id="titleId" class="connection__title">{{ singleProvider.name }}</h3>
        <MarketProviderMeta :provider="singleProvider" />
      </div>
      <ToggleSwitch
        size="compact"
        :model-value="singleProvider.enabled"
        :label="`${singleProvider.name} 启用`"
        @update:model-value="onSingleProviderEnabled"
      />
    </header>

    <header v-else class="connection__header">
      <div class="connection__heading">
        <h3 :id="titleId" class="connection__title">{{ connection.title }}</h3>
        <BaseChip v-if="connection.shared" variant="outline" size="sm">共用连接</BaseChip>
      </div>
    </header>

    <BaseField
      v-if="editableAddress"
      class="connection__field"
      label="连接地址"
      :error="editableAddress.error"
      v-slot="{ controlAttrs }"
    >
      <BaseInput
        v-bind="controlAttrs"
        :model-value="editableAddress.value"
        type="url"
        autocomplete="off"
        spellcheck="false"
        :placeholder="editableAddress.placeholder"
        @update:model-value="onAddressCommit"
      />
    </BaseField>

    <BaseField
      v-else-if="readonlyAddress"
      class="connection__field"
      label="连接地址"
      v-slot="{ controlAttrs }"
    >
      <output v-bind="controlAttrs" class="connection__readonly">
        <code class="connection__readonly-value">{{ readonlyAddress.value }}</code>
        <BaseChip variant="outline" size="sm">宿主托管</BaseChip>
      </output>
    </BaseField>

    <ConnectorNetworkEditor
      v-if="connection.networkConfigurable"
      :connection-id="connection.id"
      :connection-title="connection.title"
    />

    <template v-if="hasProviderList">
      <h4 class="connection__subsection">数据源</h4>
      <ul class="connection__providers">
        <li v-for="provider in connection.providers" :key="provider.id" class="connection__provider">
          <MarketProviderRow
            :provider="provider"
            @update:enabled="onProviderEnabled(provider.id, $event)"
          />
        </li>
      </ul>
    </template>
  </section>
</template>

<script setup lang="ts">
  import BaseField from '@vue-src/components/common/form/BaseField.vue'
  import BaseInput from '@vue-src/components/common/form/BaseInput.vue'
  import ToggleSwitch from '@vue-src/components/common/form/ToggleSwitch.vue'
  import BaseChip from '@vue-src/components/common/BaseChip.vue'
  import type { MarketConnectionView } from '@vue-src/composables/market/useMarketDataManagement.js'
  import { computed, useId } from 'vue'
  import ConnectorNetworkEditor from './ConnectorNetworkEditor.vue'
  import MarketProviderMeta from './MarketProviderMeta.vue'
  import MarketProviderRow from './MarketProviderRow.vue'

  const props = defineProps<{
    connection: MarketConnectionView
  }>()

  const emit = defineEmits<{
    'commit-address': [connectionId: string, value: string]
    'update-provider': [providerId: string, enabled: boolean]
  }>()

  const titleId = `market-connection-title-${useId()}`

  const singleProvider = computed(() =>
    props.connection.shared ? null : (props.connection.providers[0] ?? null),
  )
  const editableAddress = computed(() =>
    props.connection.address?.kind === 'editable' ? props.connection.address : null,
  )
  const readonlyAddress = computed(() =>
    props.connection.address?.kind === 'readonly' ? props.connection.address : null,
  )
  const hasProviderList = computed(
    () => props.connection.shared && props.connection.providers.length > 0,
  )

  /** 单 Provider 连接的开关直接位于连接标题行，提交仍走同一 Provider 策略入口。 */
  function onSingleProviderEnabled(enabled: boolean): void {
    const provider = singleProvider.value
    if (provider) emit('update-provider', provider.id, enabled)
  }

  /** 输入框在 change（失焦或回车）时提交地址，不在每次输入时触发连接重配。 */
  function onAddressCommit(value: string): void {
    emit('commit-address', props.connection.id, value)
  }

  /** 共用连接内的 Provider 开关与搜索启用策略在视图模型内一次提交。 */
  function onProviderEnabled(providerId: string, enabled: boolean): void {
    emit('update-provider', providerId, enabled)
  }
</script>

<style scoped>
  .connection {
    --form-control-font-size: var(--klc-text-13-font-size);
  }

  .connection + .connection {
    border-top: 1px solid var(--klc-color-ui-border);
  }

  .connection__header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--klc-space-12);
    padding: var(--klc-space-24) var(--base-modal-content-inset) var(--klc-space-8);
  }

  .connection__identity {
    display: flex;
    flex-direction: column;
    gap: var(--klc-space-4);
    min-width: 0;
  }

  .connection__heading {
    display: flex;
    align-items: center;
    gap: var(--klc-space-8);
    min-width: 0;
  }

  .connection__title {
    min-width: 0;
    margin: 0;
    overflow: hidden;
    color: var(--klc-color-ui-text);
    font-size: var(--klc-text-16-font-size);
    font-weight: var(--klc-font-weight-brand);
    line-height: var(--klc-text-16-line-height);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .connection__field {
    padding: var(--klc-space-8) var(--base-modal-content-inset);
  }

  .connection__subsection {
    margin: 0;
    padding: var(--klc-space-8) var(--base-modal-content-inset) var(--klc-space-4);
    color: var(--klc-color-ui-muted);
    font-size: var(--klc-text-label-12-font-size);
    font-weight: var(--klc-text-label-12-font-weight);
    line-height: var(--klc-text-label-12-line-height);
  }

  .connection__readonly {
    display: flex;
    align-items: center;
    gap: var(--klc-space-8);
    min-width: 0;
    margin: 0;
  }

  .connection__readonly-value {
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

  .connection__providers {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .connection__provider + .connection__provider {
    border-top: 1px solid var(--klc-color-ui-border);
  }
</style>
