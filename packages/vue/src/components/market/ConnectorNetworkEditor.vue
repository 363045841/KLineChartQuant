<!--
  单个连接的网络代理表单块：始终展示，不再折叠。
  ready 表单由独立子组件消费完整状态，组件只按 phase 判别联合渲染状态行。
-->
<template>
  <div class="source-network" role="group" :aria-label="`${connectionTitle} 网络代理`">
    <ConnectorNetworkForm
      v-if="network && network.phase === 'ready'"
      :ready="network"
      :dirty="dirty"
      :connection-title="connectionTitle"
      @select-mode="setMode"
      @select-scheme="setScheme"
      @update-host="setHost"
      @update-port="setPort"
      @test="test"
      @save="save"
    />

    <div v-else-if="network && network.phase === 'unsupported'" class="settings-list__row">
      <p class="source-network__state">此连接器不提供代理设置</p>
    </div>

    <div v-else-if="network && network.phase === 'unreachable'" class="settings-list__row">
      <p class="source-network__state">连接器未连接</p>
      <span class="settings-list__actions">
        <BaseButton size="inline" variant="link" @click="reload">重试</BaseButton>
      </span>
    </div>

    <div v-else-if="network && network.phase === 'unavailable'" class="settings-list__row">
      <p class="source-network__state source-network__state--error">
        读取代理设置失败：{{ network.message }}
      </p>
      <span class="settings-list__actions">
        <BaseButton size="inline" variant="link" @click="reload">重试</BaseButton>
      </span>
    </div>
  </div>
</template>

<script setup lang="ts">
  import './connector-network.css'

  import '@vue-src/components/settings/impl/settings-list.css'
  import '@vue-src/components/common/menu/selection-menu.css'

  import BaseButton from '@vue-src/components/common/button/BaseButton.vue'
  import { useConnectorNetworkSettings } from '@vue-src/composables/market/useConnectorNetworkSettings.js'
  import { watch } from 'vue'
  import ConnectorNetworkForm from './ConnectorNetworkForm.vue'

  const props = defineProps<{
    connectionId: string
    connectionTitle: string
  }>()

  const {
    state: network,
    dirty,
    load,
    reset,
    setMode,
    setScheme,
    setHost,
    setPort,
    save: saveNetwork,
    test: testNetwork,
  } = useConnectorNetworkSettings()

  /** 重新读取当前连接的代理配置。 */
  function reload(): void {
    void load(props.connectionId)
  }

  /** 提交当前草稿保存。 */
  function save(): void {
    void saveNetwork(props.connectionId)
  }

  /** 用当前草稿测试连通性。 */
  function test(): void {
    void testNetwork(props.connectionId)
  }

  // 进入详情即读取；切换连接时清空旧草稿并让旧请求失效。
  watch(
    () => props.connectionId,
    (connectionId) => {
      reset()
      void load(connectionId)
    },
    { immediate: true },
  )
</script>

<style scoped>
  .source-network {
    display: flex;
    flex-direction: column;
    gap: var(--settings-stack-gap, var(--klc-space-8, 8px));
    min-width: 0;
  }
</style>
