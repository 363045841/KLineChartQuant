<!--
  单个连接的网络代理 disclosure：标题行只保留标签、状态与旋转箭头，首次展开才读取 Connector。
  展开后的字段使用共享 BaseField 纵向排布，反馈与操作保留为水平列表行，不另套面板。
-->
<template>
  <section class="source-network" :aria-label="`${connectionTitle} 网络代理`">
    <button
      type="button"
      class="source-network__trigger"
      :aria-expanded="expanded"
      :aria-controls="contentId"
      @click="toggle"
    >
      <span class="source-network__label">网络代理</span>
      <span class="source-network__affix">
        <BaseChip v-if="dirty" size="sm">未保存</BaseChip>
        <IconChevronDown class="source-network__chevron" aria-hidden="true" />
      </span>
    </button>

    <div v-if="expanded && network" :id="contentId" class="source-network__content">
      <MarketDataRow v-if="network.phase === 'unsupported'">
        <p class="source-network__state">此连接器不提供代理设置</p>
      </MarketDataRow>

      <template v-else-if="network.phase === 'unreachable'">
        <MarketDataRow>
          <p class="source-network__state">连接器未连接</p>
          <template #trailing>
            <BaseButton size="inline" @click="reload">重试</BaseButton>
          </template>
        </MarketDataRow>
      </template>

      <template v-else-if="network.phase === 'unavailable'">
        <MarketDataRow>
          <p class="source-network__state source-network__state--error">
            读取代理设置失败：{{ network.message }}
          </p>
          <template #trailing>
            <BaseButton size="inline" @click="reload">重试</BaseButton>
          </template>
        </MarketDataRow>
      </template>

      <template v-else>
        <BaseField
          class="source-network__field"
          label="代理模式"
          v-slot="{ controlAttrs }"
        >
          <div
            v-bind="controlAttrs"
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
        </BaseField>

        <template v-if="network.draft.mode === 'manual'">
          <BaseField
            class="source-network__field"
            label="协议"
            v-slot="{ controlAttrs }"
          >
            <DropMenu
              fill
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

          <BaseField
            class="source-network__field"
            label="代理服务器"
            v-slot="{ controlAttrs }"
          >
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

          <BaseField
            class="source-network__field"
            label="端口"
            v-slot="{ controlAttrs }"
          >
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
        </template>

        <div v-else-if="passiveDescription" class="source-network__description">
          <p class="source-network__description-text">{{ passiveDescription }}</p>
          <pre
            v-if="network.draft.mode === 'environment'"
            class="source-network__example"
            aria-label="环境变量示例"
          >{{ ENV_PROXY_EXAMPLE }}</pre>
        </div>

        <MarketDataRow>
          <div class="source-network__feedback" aria-live="polite">
            <p
              v-if="network.error"
              class="source-network__message source-network__message--error"
              role="alert"
            >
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
                class="source-network__result"
                role="status"
              >
                <span class="source-network__dot" aria-hidden="true" />
                正常 · {{ network.test.result.latencyMs }}ms
              </span>
              <p v-else class="source-network__message source-network__message--error" role="status">
                测试失败（{{ networkTestStageLabel(network.test.result.stage) }}）：{{ network.test.result.message }}
              </p>
            </template>
          </div>
          <template #trailing>
            <BaseButton size="inline" :disabled="network.busy !== 'idle'" @click="test">
              {{ network.busy === 'testing' ? '测试中…' : '测试连通性' }}
            </BaseButton>
            <BaseButton
              size="inline"
              variant="primary"
              :disabled="!dirty || network.busy !== 'idle'"
              @click="save"
            >
              {{ network.busy === 'saving' ? '保存中…' : '保存' }}
            </BaseButton>
          </template>
        </MarketDataRow>
      </template>
    </div>
  </section>
</template>

<script setup lang="ts">
  import '@vue-src/components/common/menu/selection-menu.css'

  import type { ConnectorProxyScheme } from '@363045841yyt/klinechart-core/market-data'
  import BaseButton from '@vue-src/components/common/button/BaseButton.vue'
  import BaseField from '@vue-src/components/common/form/BaseField.vue'
  import BaseInput from '@vue-src/components/common/form/BaseInput.vue'
  import BaseChip from '@vue-src/components/common/BaseChip.vue'
  import DropMenu, { type DropMenuGroup } from '@vue-src/components/common/menu/DropMenu.vue'
  import type { DropMenuItem } from '@vue-src/components/common/menu/dropMenuTypes.js'
  import {
    CONNECTOR_NETWORK_MODES,
    type ConnectorNetworkDraft,
    type ConnectorNetworkMode,
    isConnectorNetworkDirty,
    isConnectorProxyScheme,
    networkTestStageLabel,
    useConnectorNetworkSettings,
  } from '@vue-src/composables/market/useConnectorNetworkSettings.js'
  import { IconChevronDown } from '@vue-src/icons/index.js'
  import { computed, ref, useId, watch } from 'vue'
  import MarketDataRow from './MarketDataRow.vue'

  const props = defineProps<{
    connectionId: string
    connectionTitle: string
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

  /** 草稿是否偏离已保存配置；无效输入按未保存处理。 */
  const dirty = computed(() => {
    const current = network.value
    return current?.phase === 'ready' && isConnectorNetworkDirty(current.saved, current.draft)
  })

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

  /** 当前协议文案只从选项映射读取。 */
  const schemeLabel = computed(() => {
    const current = network.value
    return current?.phase === 'ready' ? SCHEME_LABELS[current.draft.scheme] : ''
  })

  /** 非手动模式只有说明文本；手动模式由独立字段承载。 */
  const passiveDescription = computed(() => {
    const current = network.value
    if (current?.phase !== 'ready' || current.draft.mode === 'manual') return ''
    return MODE_DESCRIPTIONS[current.draft.mode]
  })

  /** 仅在当前状态可编辑时合并草稿变更。 */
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

  // 切换连接时丢弃旧连接的内存草稿，重新挂载时从折叠状态开始。
  watch(
    () => props.connectionId,
    () => {
      expanded.value = false
      reset()
    },
  )
</script>

<style scoped>
  .source-network {
    display: block;
  }

  .source-network__trigger {
    box-sizing: border-box;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--klc-space-12);
    width: 100%;
    min-block-size: var(--klc-density-comfortable);
    padding: var(--klc-space-8) var(--base-modal-content-inset);
    border: 0;
    background: transparent;
    color: var(--klc-color-ui-text);
    font: inherit;
    font-size: var(--klc-text-13-font-size);
    line-height: var(--klc-text-13-line-height);
    text-align: start;
    cursor: pointer;
    transition: background-color var(--klc-motion-dur-fast) var(--klc-motion-ease-standard);
  }

  .source-network__trigger:hover {
    background: var(--klc-color-ui-hover);
  }

  .source-network__trigger:focus-visible {
    outline: 2px solid var(--klc-color-ui-focus);
    outline-offset: -2px;
  }

  .source-network__label {
    flex: 1 1 auto;
    min-inline-size: 0;
    font-weight: var(--klc-font-weight-ui);
  }

  .source-network__affix {
    display: inline-flex;
    flex: 0 0 auto;
    align-items: center;
    gap: var(--klc-space-8);
  }

  .source-network__chevron {
    flex: none;
    width: 14px;
    height: 14px;
    color: var(--klc-color-ui-muted);
    transition: transform var(--klc-motion-dur-fast) var(--klc-motion-ease-standard);
  }

  .source-network__trigger[aria-expanded='true'] .source-network__chevron {
    transform: rotate(180deg);
  }

  .source-network__field {
    padding: var(--klc-space-8) var(--base-modal-content-inset);
  }

  .source-network__modes {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--klc-space-4);
    min-width: 0;
  }

  .source-network__description {
    display: flex;
    flex-direction: column;
    gap: var(--klc-space-8);
    min-width: 0;
    padding: var(--klc-space-4) var(--base-modal-content-inset) var(--klc-space-8);
  }

  .source-network__description-text {
    margin: 0;
    color: var(--klc-color-ui-muted);
    font-size: var(--klc-text-12-font-size);
    line-height: var(--klc-text-12-line-height);
  }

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

  .source-network__feedback {
    min-width: 0;
  }

  .source-network__state,
  .source-network__message {
    margin: 0;
    color: var(--klc-color-ui-muted);
    font-size: var(--klc-text-12-font-size);
    line-height: var(--klc-text-12-line-height);
    overflow-wrap: anywhere;
  }

  .source-network__state--error,
  .source-network__message--error {
    color: var(--klc-color-ui-danger);
  }

  .source-network__result {
    --source-network-dot-size: 4px;

    display: inline-flex;
    align-items: center;
    gap: var(--klc-space-4);
    color: var(--klc-color-ui-success);
    font-size: var(--klc-text-12-font-size);
    line-height: var(--klc-text-12-line-height);
  }

  .source-network__dot {
    flex: 0 0 auto;
    width: var(--source-network-dot-size);
    height: var(--source-network-dot-size);
    border-radius: var(--klc-radius-full);
    background: currentColor;
  }
</style>
