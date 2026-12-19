<template>
  <BaseModal
    class="agent-settings-dialog"
    body="fixed-form"
    data-hover-feedback="off"
    :open="providerSettings.open"
    :title="text.settings"
    size="xl"
    @update:open="!$event && closeProviderSettings()"
  >
    <template #tabs>
      <BaseTabs v-model="activeTab" :tabs="agentTabs" :panel-id="panelId" :aria-label="text.settings" />
    </template>

    <div class="settings agent-settings-selects">
      <div v-bind="panelAttrs" class="settings__body">
        <!-- ───────────── Provider ───────────── -->
        <section
          v-if="activeTab === 'provider'"
          class="provider"
        >
          <aside class="provider__rail" :aria-label="text.providerProfile">
            <header class="rail__title">{{ text.providerProfile }}</header>

            <AgentRowList class="rail__list">
              <AgentListRow
                v-for="profile in profileOptions"
                :key="profile.value"
                v-model:draft="profileNameDraft"
                :mode="profileRowMode(profile.value)"
                :active="profile.value === providerSettings.snapshot?.activeProfileId"
                :locale="locale"
                :rename-label="text.providerProfileName"
                :invalid="Boolean(profileNameDialogError)"
                :confirm-label="text.deleteProviderProfile"
                @select="selectProfile(profile.value)"
                @submit="submitProfileName"
                @delete="confirmRemoveProfile(profile.value)"
                @cancel="closeProfileEditor()"
              >
                {{ profile.label }}
                <template v-if="persistedProfileIds.has(profile.value)" #actions>
                  <BaseTooltip :content="text.renameProviderProfile" placement="top">
                    <BaseIconButton
                      :label="`${text.renameProviderProfile}: ${profile.label}`"
                      @click="openRenameProfile(profile.value, profile.label)"
                    >
                      <IconPencil aria-hidden="true" />
                    </BaseIconButton>
                  </BaseTooltip>
                  <BaseTooltip :content="text.deleteProviderProfile" placement="top">
                    <BaseIconButton
                      tone="danger"
                      :label="`${text.deleteProviderProfile}: ${profile.label}`"
                      @click="openDeleteProfile(profile.value)"
                    >
                      <IconTrash aria-hidden="true" />
                    </BaseIconButton>
                  </BaseTooltip>
                </template>
              </AgentListRow>

              <!-- 新建配置与其它行共用同一个编辑器，贴在列表末尾，位置不跳动 -->
              <AgentListRow
                v-if="isCreatingProfile"
                v-model:draft="profileNameDraft"
                class="rail__create"
                mode="rename"
                :locale="locale"
                :rename-label="text.providerProfileName"
                :rename-placeholder="`${text.providerProfileName}…`"
                :invalid="Boolean(profileNameDialogError)"
                :confirm-label="text.deleteProviderProfile"
                @submit="submitProfileName"
                @cancel="closeProfileEditor()"
              />
            </AgentRowList>

            <BaseButton
              v-if="!isCreatingProfile"
              class="rail__new"
              @click="openCreateProfileDialog()"
            >
              <IconPlus aria-hidden="true" />
              <span>{{ text.newProviderProfile }}</span>
            </BaseButton>

            <p v-if="profileNameDialogError" class="rail__error" role="alert">
              {{ profileNameDialogError }}
            </p>
          </aside>

          <div class="provider__detail">
            <!-- 连接：与警报表单一致，字段统一用 BaseField 纵向堆叠，间距由外层 grid 统一控制。 -->
            <section class="card connection">
              <div class="connection__form">
                <BaseField :label="text.apiProtocol" v-slot="{ controlAttrs }">
                  <DropMenu
                    class="connection__select"
                    :label="text.apiProtocol"
                    :trigger-id="controlAttrs.id"
                    :groups="protocolGroups"
                    trigger-variant="field"
                    :tooltip="false"
                    @select="(_groupId, protocol) => selectProtocol(protocol)"
                  >
                    <template #trigger>
                      <span class="selection-menu__value">{{ currentProtocolLabel }}</span>
                      <IconChevronDown class="selection-menu__chevron" aria-hidden="true" />
                    </template>
                  </DropMenu>
                </BaseField>

                <BaseField :label="text.baseUrl" v-slot="{ controlAttrs }">
                  <BaseInput
                    v-bind="controlAttrs"
                    :model-value="providerSettings.draft.baseUrl"
                    placeholder="https://api.example.com/v1"
                    @update:model-value="updateConnectionField('baseUrl', $event)"
                  />
                </BaseField>

                <BaseField :label="text.apiKey" v-slot="{ controlAttrs }">
                  <BaseInput
                    v-bind="controlAttrs"
                    :model-value="providerSettings.draft.apiKey"
                    type="password"
                    autocomplete="new-password"
                    :placeholder="apiKeyPlaceholder"
                    @update:model-value="updateConnectionField('apiKey', $event)"
                  />
                </BaseField>

                <BaseField :label="text.additionalHeaders" v-slot="{ controlAttrs }">
                  <BaseTextarea
                    v-bind="controlAttrs"
                    :model-value="providerSettings.draft.headers"
                    class="field__mono"
                    size="sm"
                    :placeholder="text.additionalHeadersPlaceholder"
                    :max-rows="12"
                    spellcheck="false"
                    @update:model-value="updateConnectionField('headers', $event)"
                  />
                </BaseField>
              </div>
            </section>

            <!-- 模型 -->
            <section class="card models">
              <header class="models__header">
                <span
                  class="models__count"
                  role="img"
                  :title="text.modelPool"
                  :aria-label="`${text.modelPool}: ${providerSettings.poolIds.size}`"
                >
                  <IconStack aria-hidden="true" />
                  {{ providerSettings.poolIds.size }}
                </span>
                <SearchField
                  v-model="modelSearch"
                  variant="compact"
                  class="models__search"
                  :placeholder="text.modelSearchPlaceholder"
                  :aria-label="text.modelSearchPlaceholder"
                  :disabled="providerSettings.catalogLoading"
                />
                <BaseTooltip :content="text.refreshModels" placement="top">
                  <BaseIconButton
                    size="lg"
                    :label="text.refreshModels"
                    :disabled="providerSettings.catalogLoading || !hasProviderConnection"
                    @click="providerSettings.refreshCatalog()"
                  >
                    <IconRefresh
                      :class="{ 'klc-spin': providerSettings.catalogLoading }"
                      aria-hidden="true"
                    />
                  </BaseIconButton>
                </BaseTooltip>
              </header>

              <ul v-if="filteredModels.length" class="models__list">
                <li
                  v-for="model in filteredModels"
                  :key="model.id"
                  class="model"
                  :class="{ 'model--offline': model.offline }"
                >
                  <span class="model__name" :title="model.name">{{ model.name }}</span>
                  <span class="model__meta">
                    <BaseChip v-if="model.contextWindow">
                      {{ formatContextWindow(model.contextWindow) }}
                    </BaseChip>
                    <small v-if="model.offline" class="model__offline">
                      {{ text.modelOffline }}
                    </small>
                    <ToggleSwitch
                      :model-value="providerSettings.poolIds.has(model.id)"
                      :label="`${text.modelPool}: ${model.name}`"
                      size="compact"
                      @update:model-value="toggleModel(model.id, $event)"
                    />
                  </span>
                </li>
              </ul>
              <p v-else class="empty">{{ text.noModelsInPool }}</p>
            </section>
          </div>
        </section>

        <!-- ───────────── Tools ───────────── -->
        <section v-else-if="activeTab === 'tools'" class="tools">
          <template v-if="providerSettings.tools.length">
            <article v-for="tool in providerSettings.tools" :key="tool.name" class="card tool">
              <header class="tool__head">
                <span class="tool__text">
                  <strong>{{ tool.label }}</strong>
                  <small>{{ tool.description }}</small>
                </span>
                <ToggleSwitch
                  :model-value="tool.enabled"
                  :label="tool.label"
                  @update:model-value="setToolEnabled(tool.name, $event)"
                />
              </header>

              <div v-if="tool.name === 'web_search'" class="field">
                <span class="field__label">{{ text.exaApiKey }}</span>
                <div class="field__row">
                  <BaseInput
                    v-model="providerSettings.exaApiKey"
                    live
                    type="password"
                    autocomplete="new-password"
                    :placeholder="
                      providerSettings.snapshot?.exaConfigured
                        ? MASKED_SECRET_PLACEHOLDER
                        : text.exaApiKeyPlaceholder
                    "
                  />
                  <BaseButton
                    size="sm"
                    :disabled="
                      !providerSettings.exaApiKey.trim() &&
                      !providerSettings.snapshot?.exaConfigured
                    "
                    @click="providerSettings.saveExaKey()"
                  >
                    {{ text.save }}
                  </BaseButton>
                </div>
                <small class="field__help">{{ text.exaApiKeyHelp }}</small>
              </div>

              <details class="tool__params">
                <summary class="tool__params-toggle">
                  <IconChevronDown class="tool__params-chevron" aria-hidden="true" />
                  <span>{{ text.toolParameters }}</span>
                </summary>
                <BaseTextarea
                  :model-value="providerSettings.toolInputs[tool.name] ?? '{}'"
                  class="field__mono"
                  size="sm"
                  :max-rows="12"
                  spellcheck="false"
                  :aria-label="`${tool.label} ${text.toolParameters}`"
                  @update:model-value="setToolInput(tool.name, $event)"
                />
              </details>

              <div class="tool__foot">
                <BaseButton
                  size="sm"
                  :disabled="!tool.enabled || providerSettings.runningToolName !== null"
                  @click="providerSettings.debugTool(tool.name)"
                >
                  {{
                    providerSettings.runningToolName === tool.name ? text.toolRunning : text.toolRun
                  }}
                </BaseButton>
              </div>

              <p v-if="providerSettings.toolErrors[tool.name]" class="tool__error" role="alert">
                {{ providerSettings.toolErrors[tool.name] }}
              </p>
              <pre v-if="providerSettings.toolResults[tool.name]" class="tool__result">{{
                providerSettings.toolResults[tool.name].content
              }}</pre>
            </article>
          </template>
          <p v-else class="empty">{{ text.noTools }}</p>
        </section>

        <!-- ───────────── Interface ───────────── -->
        <section v-else class="interface">
          <div class="card interface__list">
            <div class="row">
              <span class="row__label">{{ text.language }}</span>
              <DropMenu
                class="language-control"
                :label="text.language"
                :groups="languageGroups"
                @select="(_groupId, value) => setLocale(value)"
              >
                <template #trigger>
                  <span>{{ selectedLanguageLabel }}</span>
                  <IconChevronDown class="language-chevron" aria-hidden="true" />
                </template>
              </DropMenu>
            </div>
            <div class="row">
              <span class="row__label">{{ text.collapseReasoning }}</span>
              <ToggleSwitch
                :model-value="collapseReasoning"
                :label="text.collapseReasoning"
                @update:model-value="emit('update:collapseReasoning', $event)"
              />
            </div>
          </div>
        </section>
      </div>

      <div v-if="visibleError" class="alert" role="alert">
        <IconAlertTriangle aria-hidden="true" />
        <span>
          <strong>{{ visibleError.message }}</strong>
          <small v-if="visibleError.providerCode">{{ visibleError.providerCode }}</small>
          <small v-if="visibleError.raw" class="alert__raw">{{ visibleError.raw }}</small>
          <small v-if="visibleError.recommendedAction">
            {{ visibleError.recommendedAction }}
          </small>
        </span>
      </div>
    </div>
  </BaseModal>
</template>

<script setup lang="ts">
  import './agent-icon.css'
  import { useTabPanel } from '@vue-src/components/common/tabs/useTabPanel.js'
  import '@vue-src/components/common/menu/selection-menu.css'

  import BaseChip from '@vue-src/components/common/BaseChip.vue'
  import BaseButton from '@vue-src/components/common/button/BaseButton.vue'
  import BaseIconButton from '@vue-src/components/common/button/BaseIconButton.vue'
  import BaseModal from '@vue-src/components/common/dialog/BaseModal.vue'
  import BaseField from '@vue-src/components/common/form/BaseField.vue'
  import BaseInput from '@vue-src/components/common/form/BaseInput.vue'
  import BaseTextarea from '@vue-src/components/common/form/BaseTextarea.vue'
  import SearchField from '@vue-src/components/common/form/SearchField.vue'
  import ToggleSwitch from '@vue-src/components/common/form/ToggleSwitch.vue'
  import DropMenu, { type DropMenuGroup } from '@vue-src/components/common/menu/DropMenu.vue'
  import BaseTooltip from '@vue-src/components/common/overlay/BaseTooltip.vue'
  import BaseTabs from '@vue-src/components/common/tabs/BaseTabs.vue'
  import {
    IconAlertTriangle,
    IconChevronDown,
    IconPencil,
    IconPlus,
    IconRefresh,
    IconStack2 as IconStack,
    IconTrash,
  } from '@vue-src/icons/index.js'
  import { computed, ref, watch } from 'vue'
  import { PROVIDER_API_PROTOCOLS, type ProviderApiProtocol } from '../agent-contracts.js'
  import { AGENT_LOCALE_OPTIONS, type AgentLocale, getAgentCopy } from '../agent-copy/index.js'
  import type { AgentProviderSettingsStore } from '../browser-agent/provider-settings/types.js'
  import AgentListRow from './AgentListRow.vue'
  import AgentRowList from './AgentRowList.vue'
  import type { AgentListRowMode } from './agent-row/types.js'

  type SettingsTab = 'provider' | 'tools' | 'interface'

  /** 模型行：目录项与已下线（池中但目录已不再提供）的模型共用一套渲染。 */
  interface ModelRow {
    id: string
    name: string
    contextWindow?: number
    offline: boolean
  }

  const props = defineProps<{
    providerSettings: AgentProviderSettingsStore
    locale: AgentLocale
    collapseReasoning: boolean
  }>()

  const emit = defineEmits<{
    'update:locale': [value: AgentLocale]
    'update:collapseReasoning': [value: boolean]
  }>()

  /** 密码型凭据已保存时的掩码占位符；只提示已保存，不承载真实 Key。 */
  const MASKED_SECRET_PLACEHOLDER = '••••••••'

  /** 侧栏唯一编辑目标：新建没有目标行，重命名与删除锁定一个已保存的配置。 */
  type ProfileEditor =
    | { mode: 'create' }
    | { mode: 'rename' | 'delete'; profileId: string; name: string }
    | null

  const profileEditor = ref<ProfileEditor>(null)
  const profileNameDraft = ref('')
  const activeTab = ref<SettingsTab>('provider')
  const { panelId, panelAttrs } = useTabPanel(() => activeTab.value)
  const modelSearch = ref('')

  const text = computed(() => getAgentCopy(props.locale))
  const languageGroups = computed<DropMenuGroup[]>(() => [
    {
      id: 'language',
      label: '',
      items: AGENT_LOCALE_OPTIONS.map((option) => ({
        id: option.value,
        label: option.label,
        selection: 'radio',
        checked: option.value === props.locale,
      })),
    },
  ])
  const selectedLanguageLabel = computed(
    () => AGENT_LOCALE_OPTIONS.find((option) => option.value === props.locale)?.label,
  )
  const agentTabs = computed<ReadonlyArray<{ id: SettingsTab; label: string }>>(() => [
    { id: 'provider', label: text.value.providerSettings },
    { id: 'tools', label: text.value.tools },
    { id: 'interface', label: text.value.interface },
  ])
  const persistedProfileIds = computed(
    () => new Set(props.providerSettings.profiles.map((profile) => profile.id)),
  )
  const visibleError = computed(() => props.providerSettings.error)
  const profileNameDialogError = computed(
    () => props.providerSettings.profileNameError?.message ?? '',
  )
  const protocolGroups = computed<DropMenuGroup[]>(() => [
    {
      id: 'protocol',
      label: '',
      items: PROVIDER_API_PROTOCOLS.map((protocol) => ({
        id: protocol,
        label: protocolLabel(protocol),
        selection: 'radio',
        checked: protocol === props.providerSettings.draft.protocol,
      })),
    },
  ])
  const currentProtocolLabel = computed(() =>
    protocolLabel(props.providerSettings.draft.protocol),
  )
  const apiKeyPlaceholder = computed(() =>
    props.providerSettings.snapshot?.credentialPresent
      ? MASKED_SECRET_PLACEHOLDER
      : text.value.apiKeyPlaceholder,
  )

  /** 协议选择立即写回草稿并保存连接。 */
  function selectProtocol(value: string): void {
    props.providerSettings.setProtocol(value)
    void props.providerSettings.saveConnection()
  }

  /** 文本连接字段沿用失焦保存时机，写回草稿后提交连接。 */
  function updateConnectionField(field: 'baseUrl' | 'apiKey' | 'headers', value: string): void {
    props.providerSettings.draft[field] = value
    void props.providerSettings.saveConnection()
  }
  const profileOptions = computed(() =>
    props.providerSettings.profiles.map((profile) => ({
      value: profile.id,
      label: profile.name,
    })),
  )
  const catalogModels = computed(() => props.providerSettings.catalog?.models ?? [])
  /** 池中已下线模型：目录存在但不再提供该 id。 */
  const offlineModels = computed<ModelRow[]>(() => {
    if (!props.providerSettings.catalog) return []
    const online = new Set(catalogModels.value.map((model) => model.id))
    return props.providerSettings.models
      .filter((model) => !online.has(model.id))
      .map((model) => ({
        id: model.id,
        name: model.name,
        ...(model.contextWindow === undefined ? {} : { contextWindow: model.contextWindow }),
        offline: true,
      }))
  })
  const modelRows = computed<ModelRow[]>(() => [
    ...catalogModels.value.map((model) => ({
      id: model.id,
      name: model.name,
      ...(model.contextWindow === undefined ? {} : { contextWindow: model.contextWindow }),
      offline: false,
    })),
    ...offlineModels.value,
  ])
  const filteredModels = computed(() => {
    const query = modelSearch.value.trim().toLowerCase()
    if (!query) return modelRows.value
    return modelRows.value.filter((model) => model.name.toLowerCase().includes(query))
  })
  /** 当前是否具备可写入/可刷新的 Provider 连接（配置名与 Base URL 均存在）。 */
  const hasProviderConnection = computed(() =>
    Boolean(props.providerSettings.draft.name && props.providerSettings.draft.baseUrl.trim()),
  )
  /** 新建配置是否正在行内编辑。 */
  const isCreatingProfile = computed(() => profileEditor.value?.mode === 'create')

  /** 返回协议选择器的本地化名称。 */
  function protocolLabel(protocol: ProviderApiProtocol): string {
    return {
      'openai-completions': text.value.openAiCompletions,
      'openai-responses': text.value.openAiResponses,
    }[protocol]
  }

  /** 判断下拉返回的字符串是否为受支持的界面语言。 */
  function isAgentLocale(value: string): value is AgentLocale {
    return AGENT_LOCALE_OPTIONS.some((option) => option.value === value)
  }

  /** 提交界面语言变更，交由上层 Workspace 更新全局 locale。 */
  function setLocale(value: string): void {
    if (isAgentLocale(value)) emit('update:locale', value)
  }

  /** 将模型声明的上下文窗口格式化为紧凑标签。 */
  function formatContextWindow(value: number): string {
    if (props.locale === 'zh-CN') {
      const window =
        value >= 10_000 ? (value / 10_000).toFixed(1).replace(/\.0$/, '') : String(value)
      return `${window} 万`
    }
    const thousands = value / 1_000
    const window =
      value >= 1_000
        ? `${Number.isInteger(thousands) ? thousands : thousands.toFixed(1)}K`
        : String(value)
    return `${text.value.contextWindow} ${window}`
  }

  /** 启用即把目录项交给宿主持久化，禁用只需要池中的 id。 */
  function toggleModel(modelId: string, enabled: boolean): void {
    if (!enabled) {
      void props.providerSettings.removeModel(modelId)
      return
    }
    const model = catalogModels.value.find((item) => item.id === modelId)
    if (model) void props.providerSettings.addModel(model)
  }

  /** 更新工具启用状态。 */
  function setToolEnabled(name: string, enabled: boolean): void {
    void props.providerSettings.setToolEnabled(name, enabled)
  }

  /** 保存当前工具的 JSON 参数草稿。 */
  function setToolInput(name: string, value: string): void {
    props.providerSettings.setToolInput(name, value)
  }

  /** 切换到选择的已保存配置。 */
  function selectProfile(profileId: string): void {
    if (profileId) void props.providerSettings.selectProfile(profileId)
  }

  /** 行的展示模式：只有被编辑目标锁定的行才离开空闲态。 */
  function profileRowMode(profileId: string): AgentListRowMode {
    const editor = profileEditor.value
    return editor && editor.mode !== 'create' && editor.profileId === profileId
      ? editor.mode
      : 'idle'
  }

  /** 在列表末尾展开行内「新建配置」输入。 */
  function openCreateProfileDialog(): void {
    profileNameDraft.value = ''
    props.providerSettings.clearProfileNameError()
    profileEditor.value = { mode: 'create' }
  }

  /** 把目标配置行切换为行内重命名输入并预填当前名称。 */
  function openRenameProfile(profileId: string, name: string): void {
    profileNameDraft.value = name
    props.providerSettings.clearProfileNameError()
    profileEditor.value = { mode: 'rename', profileId, name }
  }

  /** 展开删除确认；行内焦点由共享行落在「取消」上。 */
  function openDeleteProfile(profileId: string): void {
    const name = props.providerSettings.profiles.find((item) => item.id === profileId)?.name ?? ''
    profileEditor.value = { mode: 'delete', profileId, name }
  }

  /** 退出行内编辑并清空临时名称与校验错误。 */
  function closeProfileEditor(): void {
    profileEditor.value = null
    profileNameDraft.value = ''
    props.providerSettings.clearProfileNameError()
  }

  /** 提交行内名称：创建新配置或重命名现有配置；失败时保留输入并显示错误。 */
  function submitProfileName(title: string): void {
    const editor = profileEditor.value
    if (!editor) return
    if (editor.mode === 'rename') {
      if (title === editor.name) {
        closeProfileEditor()
        return
      }
      void props.providerSettings.renameProfile(editor.profileId, title).then((succeeded) => {
        if (succeeded) closeProfileEditor()
      })
      return
    }
    void props.providerSettings.createProfile(title).then((succeeded) => {
      if (succeeded) closeProfileEditor()
    })
  }

  /** 确认删除指定配置；删除会移除凭据与模型池，不可恢复。 */
  function confirmRemoveProfile(profileId: string): void {
    closeProfileEditor()
    void props.providerSettings.deleteProfile(profileId)
  }

  /** 关闭主设置时一并退出行内编辑。 */
  function closeProviderSettings(): void {
    closeProfileEditor()
    props.providerSettings.close()
  }

  watch(
    () => props.providerSettings.open,
    (open) => {
      if (open) activeTab.value = 'provider'
    },
  )
</script>

<!-- 当前值与展开箭头的外观复用工具栏单选下拉，避免两套相似样式漂移。 -->

<style scoped>
  /* 设置弹窗里的下拉触发器统一紧凑外观：变量向下继承，不再穿透组件内部。 */
  .agent-settings-selects {
    /* 弹窗被 teleport 到 body，继承不到工作区的 --agent-chip-height；这里声明同一档控件高。 */
    --control-button-height: 26px;
    --control-button-inline-padding: calc(var(--klc-space-8, 8px) + var(--klc-space-2, 2px));
    --control-button-radius: var(--klc-radius-md, 8px);
    --control-button-font-size: var(--klc-text-12-font-size, 12px);
    --control-button-active-background: var(--klc-color-ui-hover);
    --control-button-focus-shadow: none;
    /* 设置弹窗内的共享输入/下拉原语也跟随 Agent 图标标准。 */
    --search-field-icon-size: var(--agent-icon-size);
    --search-field-clear-icon-size: var(--agent-icon-size);
    --selection-menu-chevron-size: var(--agent-icon-size);
  }

  .language-control {
    --control-button-min-width: 140px;
    --control-button-justify: space-between;
  }

  .language-chevron {
    color: var(--klc-color-ui-muted);
  }
  /* ───────── 基础 ───────── */
  .settings {
    --_gap: var(--klc-space-12, 12px);
    --_radius: var(--klc-radius-md, 8px);
    --_pad: var(--klc-space-12, 12px);
    height: 100%;
    min-height: 0;
    display: flex;
    flex-direction: column;
    gap: var(--_gap);
    color: var(--klc-color-foreground);
  }

  .settings__body {
    min-height: 0;
    flex: 1 1 auto;
    display: flex;
    flex-direction: column;
    overflow-y: auto;
    scrollbar-gutter: stable;
  }

  .card {
    border: 1px solid var(--klc-color-ui-border);
    border-radius: var(--_radius);
    background: color-mix(in srgb, var(--klc-color-ui-input) 40%, transparent);
  }

  .empty {
    margin: 0;
    padding: var(--klc-space-24, 24px) var(--klc-space-12, 12px);
    color: var(--klc-color-ui-muted);
    font-size: var(--klc-text-12-font-size, 12px);
    text-align: center;
  }

  /* ───────── 表单字段 ───────── */
  .field {
    display: grid;
    gap: 6px;
    min-width: 0;
  }

  .field__label {
    color: var(--klc-color-ui-muted);
    font-size: var(--klc-text-12-font-size, 12px);
    letter-spacing: 0.01em;
  }

  .field__help {
    color: var(--klc-color-ui-muted);
    font-size: var(--klc-text-12-font-size, 12px);
  }

  .field__row {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .field__row input {
    min-width: 0;
    flex: 1 1 auto;
  }

  .field__mono {
    font-family: var(--klc-font-family-mono);
    font-weight: var(--klc-font-weight-mono);
  }

  /* ───────── 单横线输入 ───────── */
  /* 多行字段用 BaseTextarea 的 underline 变体，不再在这里穿透改样式。 */

  /* ───────── Provider 布局 ───────── */
  .provider {
    width: 100%;
    min-height: 440px;
    display: grid;
    grid-template-columns: 164px minmax(0, 1fr);
    gap: var(--_gap);
  }

  /* 左侧配置列表：行与行内编辑器由 AgentListRow 提供，这里只负责容器与列表编排。 */
  .provider__rail {
    display: flex;
    flex-direction: column;
    gap: var(--klc-space-4, 4px);
    min-width: 0;
    padding: var(--klc-space-8, 8px) 0;
    border: 1px solid var(--klc-color-ui-border);
    border-radius: var(--_radius);
  }

  .rail__title {
    padding: 0 var(--klc-space-8, 8px);
    color: var(--klc-color-ui-muted);
    font-size: var(--klc-text-12-font-size, 12px);
    letter-spacing: 0.04em;
  }

  /* 列表撑满侧栏，行高亮由 AgentRowList 的滑动块提供。 */
  .rail__list {
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
  }

  /* 新建配置贴着列表末尾展开，替换掉原先独占底部的按钮位置。 */
  .rail__create {
    margin-top: auto;
  }

  .rail__new {
    margin: 0 var(--klc-space-8, 8px);
    --base-button-height: var(--klc-density-default, 32px);
    --base-button-inline-padding: var(--klc-space-8, 8px);
    --base-button-gap: var(--klc-space-4, 4px);
    --base-button-radius: var(--klc-radius-sm, 6px);
    --base-button-color: var(--klc-color-ui-muted);
    --base-button-background: transparent;
    --base-button-font-size: var(--klc-text-12-font-size, 12px);
    --base-button-underline: none;
    --base-button-border-style: dashed;
    --base-button-border-color: var(--klc-color-ui-border-strong);
  }

  .rail__error {
    margin: 0 var(--klc-space-8, 8px);
    color: var(--klc-color-ui-danger-text);
    font-size: var(--klc-text-12-font-size, 12px);
    line-height: 1.45;
    overflow-wrap: anywhere;
  }

  /* 右侧详情 */
  .provider__detail {
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: var(--_gap);
  }

  .connection {
    padding: var(--_pad);
  }

  .connection__form {
    display: grid;
    gap: var(--klc-space-16, 16px);
  }

  /* 表单字段内嵌的下拉占满整行，视觉与 BaseInput 字段一致。 */
  .connection__select {
    width: 100%;
    --control-button-width: 100%;
  }

  /* 模型列表 */
  .models {
    min-height: 0;
    flex: 1 1 auto;
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }

  .models__header {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 10px var(--_pad);
    border-bottom: 1px solid var(--klc-color-ui-border);
  }

  /* 模型池计数：图标 + 数字，不再用胶囊承载。 */
  .models__count {
    flex: 0 0 auto;
    display: inline-flex;
    align-items: center;
    gap: var(--klc-space-4, 4px);
    color: var(--klc-color-ui-muted);
    font-size: var(--klc-text-12-font-size, 12px);
    font-variant-numeric: var(--klc-text-numeric);
    white-space: nowrap;
  }

  .models__search {
    min-width: 0;
    flex: 1 1 auto;
  }

  .models__list {
    margin: 0;
    padding: 4px;
    list-style: none;
    min-height: 0;
    max-height: 260px;
    overflow-y: auto;
    display: grid;
    align-content: start;
    gap: 1px;
  }

  .model {
    min-width: 0;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 6px 8px;
    border-radius: var(--klc-radius-md, 8px);
    font-size: var(--klc-text-12-font-size, 12px);
    transition: background-color var(--klc-motion-dur-fast) var(--klc-motion-ease-standard);
  }

  .model:hover {
    background: var(--klc-color-ui-hover);
  }

  .model__name {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .model__meta {
    flex: 0 0 auto;
    display: inline-flex;
    align-items: center;
    gap: 10px;
  }

  /* 目录不再提供的模型仍保留在池里：置灰并标注已下线，不删除用户的选择。 */
  .model--offline .model__name {
    color: var(--klc-color-ui-muted);
    text-decoration: line-through;
  }

  .model__offline {
    color: var(--klc-color-ui-muted);
    font-size: var(--klc-text-12-font-size, 12px);
  }

  /* ───────── Tools ───────── */
  .tools {
    display: grid;
    align-content: start;
    gap: 10px;
    max-height: min(560px, calc(100vh - 230px));
  }

  .tool {
    display: grid;
    gap: 12px;
    padding: var(--_pad);
  }

  .tool__head {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: start;
    gap: 12px;
  }

  .tool__text {
    display: grid;
    gap: 3px;
  }

  .tool__text strong {
    font-size: var(--klc-text-copy-12-font-size, 12px);
  }

  .tool__text small {
    color: var(--klc-color-ui-muted);
    font-size: var(--klc-text-12-font-size, 12px);
    line-height: 1.45;
  }

  .tool__error {
    margin: 0;
    font-size: var(--klc-text-12-font-size, 12px);
    line-height: 1.45;
    color: var(--klc-color-ui-danger-text);
  }

  .tool__params {
    --tool-params-gap: 6px;

    display: grid;
    gap: var(--tool-params-gap);
    color: var(--klc-color-ui-muted);
    font-size: var(--klc-text-12-font-size, 12px);
  }

  /* 与代理设置一致的折叠按钮：隐藏原生 marker，用箭头图标表达收起/展开。 */
  .tool__params-toggle {
    display: inline-flex;
    align-items: center;
    gap: var(--tool-params-gap);
    width: fit-content;
    padding: 0;
    border: 0;
    border-radius: var(--klc-radius-xs, 4px);
    background: transparent;
    color: inherit;
    font: inherit;
    list-style: none;
    cursor: pointer;
    user-select: none;
  }

  .tool__params-toggle::-webkit-details-marker {
    display: none;
  }

  .tool__params-toggle:focus-visible {
    outline: 2px solid var(--klc-color-ui-text);
    outline-offset: 2px;
  }

  .tool__params-chevron {
    flex: 0 0 auto;
    color: var(--klc-color-ui-muted);
    transform: rotate(-90deg);
    transition: transform var(--klc-motion-dur-fast, 120ms) var(--klc-motion-ease-out, ease);
  }

  .tool__params[open] .tool__params-chevron {
    transform: rotate(0deg);
  }

  .tool__foot {
    display: flex;
    justify-content: flex-start;
    font-size: var(--klc-text-12-font-size, 12px);
  }

  .tool__result {
    box-sizing: border-box;
    width: 100%;
    min-height: 74px;
    max-height: 220px;
    margin: 0;
    padding: 10px;
    overflow: auto;
    border: 1px solid var(--klc-color-ui-border);
    border-radius: var(--klc-radius-md, 8px);
    color: var(--klc-color-ui-text);
    background: var(--klc-color-ui-input);
    font-family: var(--klc-font-family-mono);
    font-weight: var(--klc-font-weight-mono);
    font-size: var(--klc-text-11-mono-font-size, 11px);
    line-height: 1.5;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }

  /* ───────── Interface ───────── */
  .interface__list {
    display: grid;
  }

  .row {
    min-height: 52px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    padding: 10px var(--_pad);
    font-size: var(--klc-text-12-font-size, 12px);
  }

  .row + .row {
    border-top: 1px solid var(--klc-color-ui-border);
  }


  /* ───────── 错误提示 ───────── */
  .alert {
    display: grid;
    grid-template-columns: 16px minmax(0, 1fr);
    gap: 8px;
    padding: 10px 12px;
    border: 1px solid color-mix(in srgb, var(--klc-color-ui-danger-text) 45%, transparent);
    border-radius: var(--klc-radius-md, 8px);
    color: var(--klc-color-ui-danger-text);
    background: color-mix(in srgb, var(--klc-color-ui-danger-text) 8%, transparent);
    font-size: var(--klc-text-12-font-size, 12px);
    line-height: 1.45;
  }

  .alert span {
    display: grid;
    gap: 3px;
    min-width: 0;
  }

  .alert strong,
  .alert small {
    overflow-wrap: anywhere;
    font: inherit;
  }


/* ───────── 窄屏 ───────── */
  @media (max-width: 640px) {
    .provider {
      grid-template-columns: 1fr;
    }

    .models__header {
      flex-wrap: wrap;
    }

    .models__search {
      min-width: 120px;
    }
  }
</style>
