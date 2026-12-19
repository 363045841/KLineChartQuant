<!--
  单个连接的网络代理设置：默认折叠，首次展开时读取 Connector 的持久化配置。
  折叠状态只保留在当前组件实例内，不记忆、不持久化；直接平铺在数据源分组卡片内，不另套卡片。
-->
<template>
  <section class="source-network" :aria-label="`${connectionTitle} 网络代理`">
    <header class="source-network__header">
      <div class="source-network__heading">
        <button
          type="button"
          class="source-network__toggle"
          :aria-expanded="expanded"
          :aria-controls="contentId"
          @click="toggle"
        >
          <IconChevronDown
            class="source-network__chevron"
            :class="{ 'is-expanded': expanded }"
            aria-hidden="true"
          />
          <span class="source-network__title">网络代理</span>
        </button>
        <span v-if="network?.phase === 'ready' && network.dirty" class="source-network__badge">
          未保存
        </span>
      </div>
      <div
        v-if="expanded && network?.phase === 'ready'"
        class="source-network__modes"
        role="group"
        :aria-label="`${connectionTitle} 代理模式`"
      >
        <BaseButton
          v-for="option in MODE_OPTIONS"
          :key="option.value"
          variant="chip"
          :data-network-mode="option.value"
          :aria-pressed="network.draft.mode === option.value"
          :disabled="network.busy !== 'idle'"
          @click="setMode(option.value)"
        >
          {{ option.label }}
        </BaseButton>
      </div>
    </header>

    <div v-if="expanded && network" :id="contentId" class="source-network__content">
      <p v-if="network.phase === 'unsupported'" class="source-network__state">
        此连接器不提供代理设置
      </p>
      <div v-else-if="network.phase === 'unreachable'" class="source-network__state-row">
        <span class="source-network__state">连接器未连接</span>
        <BaseButton size="sm" @click="reload">重试</BaseButton>
      </div>
      <div v-else-if="network.phase === 'unavailable'" class="source-network__state-row">
        <span class="source-network__state source-network__state--error">
          读取代理设置失败：{{ network.message }}
        </span>
        <BaseButton size="sm" @click="reload">重试</BaseButton>
      </div>
      <template v-else>
        <div v-if="network.draft.mode === 'manual'" class="source-network__manual">
          <BaseField class="source-network__field source-network__field--scheme" label="协议" v-slot="{ controlAttrs }">
            <DropMenu
              class="source-network__scheme"
              trigger-variant="field"
              :trigger-id="controlAttrs.id"
              :label="`${connectionTitle} 代理协议`"
              :groups="schemeGroups"
              :tooltip="false"
              :disabled="network.busy !== 'idle'"
              @select="onSchemeSelect"
            >
              <template #trigger>
                <span class="selection-menu__value">{{ schemeLabel }}</span>
                <IconChevronDown class="selection-menu__chevron" aria-hidden="true" />
              </template>
            </DropMenu>
          </BaseField>
          <BaseField class="source-network__field source-network__field--host" label="代理服务器" v-slot="{ controlAttrs }">
            <BaseInput
              v-bind="controlAttrs"
              :model-value="network.draft.host"
              live
              type="text"
              inputmode="url"
              autocomplete="off"
              spellcheck="false"
              placeholder="主机名或 IP"
              :aria-label="`${connectionTitle} 代理服务器`"
              :disabled="network.busy !== 'idle'"
              @update:model-value="setHost"
            />
          </BaseField>
          <BaseField class="source-network__field source-network__field--port" label="端口" v-slot="{ controlAttrs }">
            <BaseInput
              v-bind="controlAttrs"
              :model-value="network.draft.port"
              live
              type="text"
              inputmode="numeric"
              autocomplete="off"
              placeholder="1–65535"
              :aria-label="`${connectionTitle} 代理端口`"
              :disabled="network.busy !== 'idle'"
              @update:model-value="setPort"
            />
          </BaseField>
        </div>
        <div v-else class="source-network__description">
          <p class="source-network__description-text">
            {{ MODE_DESCRIPTIONS[network.draft.mode] }}
          </p>
          <pre
            v-if="network.draft.mode === 'environment'"
            class="source-network__example"
            aria-label="环境变量示例"
          ><code>{{ ENV_PROXY_EXAMPLE }}</code></pre>
        </div>

        <footer class="source-network__footer">
          <div class="source-network__feedback" aria-live="polite">
            <p v-if="network.error" class="source-network__message source-network__message--error" role="alert">
              {{ network.error }}
            </p>
            <p
              v-else-if="network.test.kind === 'error'"
              class="source-network__message source-network__message--error"
              role="status"
            >
              测试失败：{{ network.test.message }}
            </p>
            <template v-else-if="network.test.kind === 'result'">
              <span
                v-if="network.test.result.status === 'ok'"
                class="source-network__pill source-network__pill--ok"
                role="status"
              >
                <span class="source-network__dot" aria-hidden="true" />
                正常 · {{ network.test.result.latencyMs }}ms
              </span>
              <span v-else class="source-network__message source-network__message--error" role="status">
                测试失败（{{ stageLabel(network.test.result.stage) }}）：{{ network.test.result.message }}
              </span>
            </template>
          </div>
          <div class="source-network__actions">
            <BaseButton size="sm" :disabled="network.busy !== 'idle'" @click="test">
              {{ network.busy === 'testing' ? '测试中…' : '测试连通性' }}
            </BaseButton>
            <BaseButton
              size="sm"
              variant="primary"
              :disabled="!network.dirty || network.busy !== 'idle'"
              @click="save"
            >
              {{ network.busy === 'saving' ? '保存中…' : '保存' }}
            </BaseButton>
          </div>
        </footer>
      </template>
    </div>
  </section>
</template>

<script setup lang="ts">
  import BaseButton from '@vue-src/components/common/button/BaseButton.vue'
  import BaseField from '@vue-src/components/common/form/BaseField.vue'
  import BaseInput from '@vue-src/components/common/form/BaseInput.vue'
  import DropMenu, { type DropMenuGroup } from '@vue-src/components/common/menu/DropMenu.vue'
  import type { DropMenuItem } from '@vue-src/components/common/menu/dropMenuTypes.js'
  import type { ConnectorProxyScheme } from '@363045841yyt/klinechart-core/market-data'
  import {
    type ConnectorNetworkDraft,
    type ConnectorNetworkMode,
    isConnectorProxyScheme,
    networkTestStageLabel,
    useConnectorNetworkSettings,
  } from '@vue-src/composables/market/useConnectorNetworkSettings.js'
  import '@vue-src/components/common/form/form-control.css'
  import '@vue-src/components/common/menu/selection-menu.css'
  import { IconChevronDown } from '@vue-src/icons/index.js'
  import { computed, ref, useId, watch } from 'vue'

  const props = defineProps<{
    show: boolean
    connectionId: string
    connectionTitle: string
  }>()

  const MODE_OPTIONS: ReadonlyArray<{ value: ConnectorNetworkMode; label: string }> = [
    { value: 'direct', label: '直连' },
    { value: 'manual', label: '代理服务器' },
    { value: 'environment', label: '环境变量' },
  ]

  const SCHEME_OPTIONS: ReadonlyArray<{ value: ConnectorProxyScheme; label: string }> = [
    { value: 'http', label: 'HTTP' },
    { value: 'socks5', label: 'SOCKS5' },
  ]

  const SCHEME_LABELS: Readonly<Record<ConnectorProxyScheme, string>> = {
    http: 'HTTP',
    socks5: 'SOCKS5',
  }

  const MODE_DESCRIPTIONS: Readonly<Record<'direct' | 'environment', string>> = {
    direct: '所有出站请求直接连接上游，不读取系统或环境代理。',
    environment: '读取 Connector 进程的 HTTP_PROXY / HTTPS_PROXY / NO_PROXY 环境变量，例如：',
  }

  const ENV_PROXY_EXAMPLE = [
    'HTTP_PROXY=http://127.0.0.1:7890',
    'HTTPS_PROXY=http://127.0.0.1:7890',
    'NO_PROXY=localhost,.internal.example',
  ].join('\n')

  const {
    state: network,
    load,
    reset,
    updateDraft,
    save: saveNetwork,
    test: testNetwork,
  } = useConnectorNetworkSettings()
  const expanded = ref(false)
  const contentId = `source-network-content-${useId()}`
  const stageLabel = networkTestStageLabel

  /** 协议下拉项：当前草稿协议作为唯一选中项。 */
  const schemeGroups = computed<readonly DropMenuGroup[]>(() => {
    const current = network.value
    if (current?.phase !== 'ready') return []
    return [
      {
        id: 'scheme',
        label: '',
        items: SCHEME_OPTIONS.map((option): DropMenuItem => ({
          id: option.value,
          label: option.label,
          checked: option.value === current.draft.scheme,
          selection: 'radio',
        })),
      },
    ]
  })

  /** 触发按钮展示的当前协议名称。 */
  const schemeLabel = computed(() => {
    const current = network.value
    return current?.phase === 'ready' ? SCHEME_LABELS[current.draft.scheme] : ''
  })

  /** 仅在草稿就绪时基于现有字段合并变更。 */
  function patchDraft(patch: Partial<ConnectorNetworkDraft>): void {
    const current = network.value
    if (current?.phase !== 'ready') return
    updateDraft({ ...current.draft, ...patch })
  }

  function setMode(mode: ConnectorNetworkMode): void {
    patchDraft({ mode })
  }

  function setHost(value: string): void {
    patchDraft({ host: value })
  }

  function setPort(value: string): void {
    patchDraft({ port: value })
  }

  function onSchemeSelect(_groupId: string, itemId: string): void {
    if (isConnectorProxyScheme(itemId)) patchDraft({ scheme: itemId })
  }

  /** 展开时才首次读取 Connector 配置；折叠后再展开复用内存结果。 */
  function toggle(): void {
    expanded.value = !expanded.value
    if (expanded.value && network.value === null) void load(props.connectionId)
  }

  function reload(): void {
    void load(props.connectionId)
  }

  function save(): void {
    void saveNetwork(props.connectionId)
  }

  function test(): void {
    void testNetwork(props.connectionId)
  }

  // 重新打开面板或切换连接回到默认折叠，并丢弃上次内存草稿。
  watch(
    () => `${props.show}:${props.connectionId}`,
    () => {
      expanded.value = false
      reset()
    },
    { immediate: true },
  )
</script>

<style scoped>
  .source-network {
    --source-network-toggle-gap: 6px;
    --source-network-chevron-size: 14px;

    display: flex;
    flex-direction: column;
    gap: var(--klc-space-12, 12px);
    margin: 0 var(--source-group-inset, 14px) var(--source-group-row-gap, 10px);
  }

  .source-network__header {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--klc-space-8, 8px);
  }

  .source-network__heading {
    display: flex;
    align-items: center;
    gap: var(--klc-space-8, 8px);
    min-width: 0;
  }

  .source-network__toggle {
    display: inline-flex;
    align-items: center;
    gap: var(--source-network-toggle-gap);
    padding: 0;
    border: 0;
    border-radius: var(--klc-radius-xs, 4px);
    background: transparent;
    color: inherit;
    font: inherit;
    cursor: pointer;
  }

  .source-network__toggle:focus-visible {
    outline: 2px solid var(--klc-color-ui-text);
    outline-offset: 2px;
  }

  .source-network__chevron {
    flex: 0 0 auto;
    width: var(--source-network-chevron-size);
    height: var(--source-network-chevron-size);
    color: var(--klc-color-ui-muted);
    transform: rotate(-90deg);
    transition: transform var(--klc-motion-dur-fast) var(--klc-motion-ease-out);
  }

  .source-network__chevron.is-expanded {
    transform: rotate(0deg);
  }

  .source-network__title {
    color: var(--klc-color-ui-text);
    font-size: var(--klc-text-12-font-size, 12px);
    font-weight: 500;
    line-height: var(--klc-text-12-line-height, 16px);
  }

  .source-network__badge {
    padding: 0 6px;
    border-radius: 999px;
    background: color-mix(in srgb, var(--klc-color-ui-warning) 16%, transparent);
    color: var(--klc-color-ui-warning);
    font-size: 10px;
    line-height: 16px;
    white-space: nowrap;
  }

  .source-network__content {
    display: flex;
    flex-direction: column;
    gap: var(--klc-space-12, 12px);
  }

  .source-network__state {
    margin: 0;
    color: var(--klc-color-ui-muted);
    font-size: var(--klc-text-12-font-size, 12px);
    line-height: var(--klc-text-12-line-height, 16px);
  }

  .source-network__state--error {
    color: var(--klc-color-ui-danger);
  }

  .source-network__state-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--klc-space-8, 8px);
  }

  .source-network__modes {
    display: flex;
    flex-wrap: wrap;
    gap: var(--klc-space-4, 4px);
    min-inline-size: 0;
  }

  .source-network__manual {
    display: grid;
    grid-template-areas: 'scheme host port';
    grid-template-columns: 104px minmax(0, 1fr) 92px;
    gap: var(--klc-space-8, 8px);
    min-width: 0;
  }

  .source-network__field {
    min-width: 0;
  }

  .source-network__field--scheme {
    grid-area: scheme;
  }

  .source-network__field--host {
    grid-area: host;
  }

  .source-network__field--port {
    grid-area: port;
  }

  .source-network__scheme {
    width: 100%;
    --control-button-width: 100%;
  }

  .source-network__description {
    display: flex;
    flex-direction: column;
    gap: var(--klc-space-8, 8px);
    margin: 0;
  }

  .source-network__description-text {
    margin: 0;
    color: var(--klc-color-ui-muted);
    font-size: var(--klc-text-12-font-size, 12px);
    line-height: var(--klc-text-12-line-height, 16px);
  }

  .source-network__example {
    margin: 0;
    padding: var(--klc-space-8, 8px) var(--klc-space-12, 12px);
    overflow-x: auto;
    border: 1px solid var(--klc-color-ui-border);
    border-radius: var(--klc-radius-sm, 6px);
    background: var(--klc-color-ui-surface);
    color: var(--klc-color-ui-text-secondary);
    font-family: var(--klc-font-family-mono);
    font-size: var(--klc-text-11-mono-font-size, 11px);
    line-height: 1.6;
    white-space: pre;
  }

  .source-network__footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--klc-space-12, 12px);
    min-height: 24px;
  }

  .source-network__feedback {
    flex: 1;
    min-width: 0;
  }

  .source-network__message {
    margin: 0;
    font-size: var(--klc-text-12-font-size, 12px);
    line-height: var(--klc-text-12-line-height, 16px);
    overflow-wrap: anywhere;
  }

  .source-network__message--error {
    color: var(--klc-color-ui-danger);
  }

  .source-network__pill {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 2px 8px;
    border-radius: 999px;
    font-size: var(--klc-text-12-font-size, 12px);
    line-height: 16px;
    white-space: nowrap;
  }

  .source-network__pill--ok {
    background: color-mix(in srgb, var(--klc-color-ui-success) 14%, transparent);
    color: var(--klc-color-ui-success);
  }

  .source-network__dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: currentColor;
  }

  .source-network__actions {
    display: flex;
    flex: 0 0 auto;
    gap: var(--klc-space-8, 8px);
  }

  @media (max-width: 520px) {
    .source-network__manual {
      grid-template-areas:
        'scheme port'
        'host host';
      grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    }

    .source-network__footer {
      align-items: flex-end;
      flex-direction: column;
    }
  }
</style>
