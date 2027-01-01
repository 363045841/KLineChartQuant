<!--
  网络代理 ready 表单：只消费完整的 ready 状态并发出显式草稿与动作事件。
  组件内不判断 phase，不补默认值；协议选项与说明全部由当前草稿直接派生。
-->
<template>
  <SettingsRow label="代理模式">
    <BaseSegmentedControl
      :model-value="ready.draft.mode"
      :options="MODE_OPTIONS"
      :disabled="ready.busy !== 'idle'"
      :aria-label="`${connectionTitle} 代理模式`"
      @update:model-value="emit('select-mode', $event)"
    />
  </SettingsRow>

  <template v-if="ready.draft.mode === 'manual'">
    <SettingsRow label="协议">
      <DropMenu
        trigger-variant="select"
        :trigger-value="schemeLabel"
        :label="`${connectionTitle} 代理协议`"
        :groups="schemeGroups"
        :tooltip="false"
        :disabled="ready.busy !== 'idle'"
        @select="onSchemeSelect"
      />
    </SettingsRow>

    <SettingsRow label="代理服务器">
      <BaseInput
        :model-value="ready.draft.host"
        live
        type="text"
        inputmode="url"
        autocomplete="off"
        spellcheck="false"
        placeholder="主机名或 IP"
        :aria-label="`${connectionTitle} 代理服务器`"
        :disabled="ready.busy !== 'idle'"
        @update:model-value="emit('update-host', $event)"
      />
    </SettingsRow>

    <SettingsRow label="端口">
      <BaseInput
        :model-value="ready.draft.port"
        live
        type="text"
        inputmode="numeric"
        autocomplete="off"
        placeholder="1–65535"
        :aria-label="`${connectionTitle} 代理端口`"
        :disabled="ready.busy !== 'idle'"
        @update:model-value="emit('update-port', $event)"
      />
    </SettingsRow>
  </template>

  <template v-else>
    <p class="settings-hint">{{ passiveDescription }}</p>
    <pre
      v-if="ready.draft.mode === 'environment'"
      class="source-network__example"
      aria-label="环境变量示例"
    >{{ ENV_PROXY_EXAMPLE }}</pre>
  </template>

  <div class="settings-list__row">
    <div class="source-network__feedback" aria-live="polite">
      <p
        v-if="ready.error"
        class="source-network__message source-network__message--error"
        role="alert"
      >
        {{ ready.error }}
      </p>
      <p
        v-else-if="ready.test.kind === 'error'"
        class="source-network__message source-network__message--error"
        role="status"
      >
        测试失败：{{ ready.test.message }}
      </p>
      <template v-else-if="ready.test.kind === 'result'">
        <span
          v-if="ready.test.result.status === 'ok'"
          class="source-network__result"
          role="status"
        >
          <span class="source-network__dot" aria-hidden="true" />
          正常 · {{ ready.test.result.latencyMs }}ms
        </span>
        <p v-else class="source-network__message source-network__message--error" role="status">
          测试失败（{{ networkTestStageLabel(ready.test.result.stage) }}）：{{ ready.test.result.message }}
        </p>
      </template>
    </div>
    <span class="settings-list__actions">
      <BaseChip v-if="dirty">未保存</BaseChip>
      <BaseButton
        variant="link"
        size="xs"
        :disabled="ready.busy !== 'idle'"
        @click="emit('test')"
      >
        {{ ready.busy === 'testing' ? '测试中…' : '测试连通性' }}
      </BaseButton>
      <BaseButton
        variant="link"
        size="xs"
        :disabled="!dirty || ready.busy !== 'idle'"
        @click="emit('save')"
      >
        {{ ready.busy === 'saving' ? '保存中…' : '保存' }}
      </BaseButton>
    </span>
  </div>
</template>

<script setup lang="ts">
  import './connector-network.css'
  import '@vue-src/components/settings/impl/settings-list.css'

  import type { ConnectorProxyScheme } from '@363045841yyt/klinechart-core/market-data'
  import BaseChip from '@vue-src/components/common/BaseChip.vue'
  import BaseButton from '@vue-src/components/common/button/BaseButton.vue'
  import BaseInput from '@vue-src/components/common/form/BaseInput.vue'
  import BaseSegmentedControl from '@vue-src/components/common/form/BaseSegmentedControl.vue'
  import DropMenu, { type DropMenuGroup } from '@vue-src/components/common/menu/DropMenu.vue'
  import type { DropMenuItem } from '@vue-src/components/common/menu/dropMenuTypes.js'
  import SettingsRow from '@vue-src/components/settings/impl/SettingsRow.vue'
  import {
    CONNECTOR_NETWORK_MODES,
    type ConnectorNetworkMode,
    type ConnectorNetworkReadyState,
    networkTestStageLabel,
  } from '@vue-src/composables/market/useConnectorNetworkSettings.js'
  import { computed } from 'vue'

  const props = defineProps<{
    ready: ConnectorNetworkReadyState
    dirty: boolean
    connectionTitle: string
  }>()

  const emit = defineEmits<{
    'select-mode': [mode: ConnectorNetworkMode]
    'select-scheme': [scheme: string]
    'update-host': [host: string]
    'update-port': [port: string]
    test: []
    save: []
  }>()

  const MODE_LABELS: Readonly<Record<ConnectorNetworkMode, string>> = {
    direct: '直连',
    manual: '代理服务器',
    environment: '环境变量',
  }
  const MODE_OPTIONS: ReadonlyArray<{ value: ConnectorNetworkMode; label: string }> =
    CONNECTOR_NETWORK_MODES.map((value) => ({ value, label: MODE_LABELS[value] }))

  const SCHEME_LABELS: Readonly<Record<ConnectorProxyScheme, string>> = {
    http: 'HTTP',
    socks5: 'SOCKS5',
  }
  const SCHEME_OPTIONS: ReadonlyArray<{ value: ConnectorProxyScheme; label: string }> = [
    { value: 'http', label: SCHEME_LABELS.http },
    { value: 'socks5', label: SCHEME_LABELS.socks5 },
  ]

  const MODE_DESCRIPTIONS: Readonly<Record<'direct' | 'environment', string>> = {
    direct: '所有出站请求直接连接上游，不读取系统或环境代理。',
    environment: '读取 Connector 进程的 HTTP_PROXY / HTTPS_PROXY / NO_PROXY 环境变量，例如：',
  }

  const ENV_PROXY_EXAMPLE = [
    'HTTP_PROXY=http://127.0.0.1:7890',
    'HTTPS_PROXY=http://127.0.0.1:7890',
    'NO_PROXY=localhost,.internal.example',
  ].join('\n')

  /** 协议下拉项：当前草稿协议作为唯一选中项。 */
  const schemeGroups = computed<readonly DropMenuGroup[]>(() => [
    {
      id: 'scheme',
      label: '',
      items: SCHEME_OPTIONS.map(
        (option): DropMenuItem => ({
          id: option.value,
          label: option.label,
          checked: option.value === props.ready.draft.scheme,
          selection: 'radio',
        }),
      ),
    },
  ])

  /** 当前协议文案只从选项映射读取。 */
  const schemeLabel = computed(() => SCHEME_LABELS[props.ready.draft.scheme])

  /** 非手动模式只有说明文本；手动模式由独立字段承载。 */
  const passiveDescription = computed(() =>
    props.ready.draft.mode === 'manual' ? '' : MODE_DESCRIPTIONS[props.ready.draft.mode],
  )

  /** 协议选择交给显式动作校验，这里只转发原始选项 id。 */
  function onSchemeSelect(_groupId: string, itemId: string): void {
    emit('select-scheme', itemId)
  }
</script>

<style scoped>
  .source-network__example {
    margin: 0;
    padding: var(--klc-space-8) var(--klc-space-12);
    overflow-x: auto;
    border: 1px solid var(--klc-color-ui-border);
    border-radius: var(--klc-radius-sm);
    background: var(--klc-color-ui-surface);
    color: var(--klc-color-ui-text-secondary);
    font-family: var(--klc-font-family-mono);
    font-size: var(--klc-text-11-mono-font-size);
    font-weight: var(--klc-font-weight-mono);
    line-height: 1.6;
    white-space: pre;
  }
</style>
