<template>
  <div class="composer__input agent-raised-surface">
    <AgentContentEditor
      class="composer__editor"
      :parts="parts"
      :locale="locale"
      :error="imagesBlocked ? text.imageUnsupportedModel : imageError"
      :disabled="running"
      textarea-variant="plain"
      :max-rows="6"
      :placeholder="text.composerPlaceholder"
      :aria-label="text.composerPlaceholder"
      @update-text="(partIndex, value) => emit('update-text', partIndex, value)"
      @remove-part="(partIndex) => emit('remove-part', partIndex)"
      @add-files="(files) => emit('add-images', files)"
      @keydown="onKeydown"
    />
    <div class="composer__footer">
      <div class="composer__meta">
        <AgentImagePickerButton
          :locale="locale"
          :disabled="!canAttachImages || running"
          @add-files="(files) => emit('add-images', files)"
        />
        <DropMenu
          class="composer__model"
          :label="text.model"
          :groups="modelGroups"
          :empty-text="text.noModelsInPool"
          :disabled="running || !hasConfiguredProvider"
          :tooltip="false"
          placement="top"
          @select="selectModel"
        >
          <template #trigger="{ open }">
            <span class="composer__model-value truncate-text">{{ modelTriggerLabel }}</span>
            <IconChevronDown
              class="composer__trigger-chevron"
              :size="16"
              :class="{ 'is-open': open }"
              aria-hidden="true"
            />
          </template>
        </DropMenu>
        <DropMenu
          v-if="selectedModel?.reasoningEfforts?.length"
          class="composer__reasoning"
          placement="top"
          :groups="reasoningGroups"
          :label="text.reasoningEffort"
          :disabled="running"
          :tooltip="false"
          @select="(_groupId, value) => emit('reasoning-effort', value)"
        >
          <template #trigger="{ open }">
            <span class="composer__reasoning-value">{{ selectedModelSelection?.reasoningEffort || text.reasoning }}</span>
            <IconChevronDown
              class="composer__trigger-chevron"
              :size="16"
              :class="{ 'is-open': open }"
              aria-hidden="true"
            />
          </template>
        </DropMenu>
      </div>
      <DropMenu
        class="composer__mode"
        :label="modeMenuLabel"
        :groups="modeGroups"
        :tooltip="false"
        placement="top"
        @select="selectMode"
      >
        <template #trigger="{ open }">
          <span class="composer__mode-value">{{ modeLabel }}</span>
          <IconChevronDown
            class="composer__trigger-chevron"
            :size="16"
            :class="{ 'is-open': open }"
            aria-hidden="true"
          />
        </template>
      </DropMenu>
      <BaseTooltip v-if="running" :content="text.stop" placement="top">
        <AgentSendButton action="stop" :label="text.stop" @click="emit('stop')" />
      </BaseTooltip>
      <BaseTooltip v-else :content="text.send" placement="top">
        <AgentSendButton
          :label="text.send"
          :disabled="!hasContent || imagesBlocked"
          @click="emit('send')"
        />
      </BaseTooltip>
    </div>
  </div>
</template>

<script setup lang="ts">
  import './agent-surface.css'
  import '@vue-src/components/common/truncate-text.css'

  import type { AgentRunMode } from '@363045841yyt/klinechart-agent-runtime'
  import DropMenu, { type DropMenuGroup } from '@vue-src/components/common/menu/DropMenu.vue'
  import BaseTooltip from '@vue-src/components/common/overlay/BaseTooltip.vue'
  import { IconChevronDown } from '@vue-src/icons/index.js'
  import { computed } from 'vue'
  import type { ProviderSnapshot } from '../agent-contracts.js'
  import { isProviderEnabled, resolveModelPreference } from '../agent-contracts.js'
  import { type AgentLocale, getAgentCopy } from '../agent-copy/index.js'
  import { providerModelPoolGroups } from '../browser-agent/provider-settings/impl/providerModelPool.js'
  import { imagePartsOf, normalizeUserContent } from '../user-content/impl/user-content.js'
  import type { UserContentPart } from '../user-content/types.js'
  import AgentContentEditor from './AgentContentEditor.vue'
  import AgentImagePickerButton from './AgentImagePickerButton.vue'
  import AgentSendButton from './AgentSendButton.vue'

  const props = defineProps<{
    parts: readonly UserContentPart[]
    canAttachImages: boolean
    imageError: string
    running: boolean
    mode: AgentRunMode
    locale: AgentLocale
    snapshot: ProviderSnapshot | null
  }>()
  const emit = defineEmits<{
    'update-text': [partIndex: number, text: string]
    'remove-part': [partIndex: number]
    'add-images': [files: File[]]
    send: []
    stop: []
    model: [providerId: string, modelId: string]
    'reasoning-effort': [value: string]
    'mode-change': [value: AgentRunMode]
  }>()

  const text = computed(() => getAgentCopy(props.locale))
  /** 模型切换为不支持图片后，已附加的图片必须先移除或换回支持的模型才能发送。 */
  const imagesBlocked = computed(
    () => imagePartsOf(props.parts).length > 0 && !props.canAttachImages,
  )
  const hasContent = computed(() => normalizeUserContent(props.parts).length > 0)
  /** 快照就绪前模型列表还在拉取；派生自同一次 props，不再单独传一个 loading 标志。 */
  const modelsLoading = computed(() => props.snapshot === null)
  const selectedModelSelection = computed(() => props.snapshot?.selectedModel ?? null)
  const resolvedSelection = computed(() =>
    resolveModelPreference(props.snapshot?.providers ?? [], selectedModelSelection.value),
  )
  const selectedModel = computed(() => resolvedSelection.value?.model ?? null)
  const hasConfiguredProvider = computed(
    () =>
      props.snapshot?.providers.some(
        (provider) => isProviderEnabled(provider) && provider.credentialPresent,
      ) ?? false,
  )
  const modelGroups = computed<DropMenuGroup[]>(() =>
    providerModelPoolGroups(props.snapshot, selectedModelSelection.value),
  )
  const modelTriggerLabel = computed(() => {
    if (selectedModel.value) return selectedModel.value.name
    return modelsLoading.value ? text.value.loadingModels : text.value.modelPlaceholder
  })
  const reasoningGroups = computed<DropMenuGroup[]>(() => [
    {
      id: 'reasoning',
      label: '',
      items: (selectedModel.value?.reasoningEfforts ?? []).map((effort) => ({
        id: effort,
        label: effort,
        selection: 'radio',
        checked: effort === selectedModelSelection.value?.reasoningEffort,
      })),
    },
  ])
  /** 模式色点：Plan 只读分析用危险色，Build 会改动图表用成功色。 */
  const MODE_DOT: Record<AgentRunMode, string> = {
    plan: 'var(--klc-color-ui-danger)',
    build: 'var(--klc-color-ui-success)',
  }
  const modeLabel = computed(() =>
    props.mode === 'plan' ? text.value.planMode : text.value.buildMode,
  )
  const modeMenuLabel = computed(() => `${text.value.mode}: ${modeLabel.value}`)
  const modeGroups = computed<DropMenuGroup[]>(() => [
    {
      id: 'mode',
      label: '',
      items: [
        {
          id: 'plan',
          label: text.value.planMode,
          dot: MODE_DOT.plan,
          checked: props.mode === 'plan',
          selection: 'radio',
        },
        {
          id: 'build',
          label: text.value.buildMode,
          dot: MODE_DOT.build,
          checked: props.mode === 'build',
          selection: 'radio',
        },
      ],
    },
  ])

  /** 模式 id 只可能来自本组菜单的两个取值，其余值忽略。 */
  function selectMode(_groupId: string, value: string): void {
    if (value === 'plan' || value === 'build') emit('mode-change', value)
  }

  /** 从模型菜单选择模型并上报所属提供商与模型。 */
  function selectModel(providerId: string, modelId: string): void {
    emit('model', providerId, modelId)
  }

  function onKeydown(event: KeyboardEvent): void {
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return
    event.preventDefault()
    if (!props.running && !imagesBlocked.value && hasContent.value) emit('send')
  }
</script>

<style scoped>
  .composer__input {
    --composer-inset: var(--klc-space-16, 16px);
    --base-textarea-padding-block: 0px;
    --base-textarea-padding-inline: 0px;
    --base-textarea-font-size: var(--klc-text-copy-13-font-size, 13px);
    --base-textarea-line-height: 1.5;
    --base-textarea-radius: var(--agent-control-radius, var(--klc-radius-md, 8px));

    display: flex;
    flex-direction: column;
    min-width: 0;
    margin: 0 var(--agent-gutter, 12px);
    /* 底色、圆角、边缘与深色薄光来自 .agent-raised-surface。 */
  }

  .composer__editor {
    padding: var(--composer-inset) var(--composer-inset) 0;
  }

  .composer__footer {
    display: flex;
    align-items: center;
    gap: var(--klc-space-8, 8px);
    padding: 0 var(--composer-inset) var(--composer-inset);
  }

  .composer__meta {
    min-width: 0;
    flex: 1 1 auto;
    display: flex;
    align-items: center;
    gap: var(--klc-space-8, 8px);
  }
  .composer__model,
  .composer__reasoning,
  .composer__mode {
    --control-button-height: var(--agent-chip-height, 26px);
    --control-button-inline-padding: calc(var(--klc-space-8, 8px) + var(--klc-space-2, 2px));
    --control-button-radius: var(--klc-radius-md, 8px);
    --control-button-font-size: var(--klc-text-12-font-size, 12px);
    --control-button-active-background: var(--klc-color-ui-hover);
    --control-button-focus-shadow: none;
    --control-button-max-width: 160px;

    min-width: 0;
  }

  .composer__reasoning {
    --control-button-color: var(--klc-color-ui-text);
    --control-button-active-background: var(--klc-color-agent-composer-control-hover);
    --control-button-focus-background: var(--klc-color-agent-composer-control-hover);
    --control-button-focus-shadow: 0 0 0 2px color-mix(in srgb, var(--klc-color-ui-focus) 24%, transparent);
    --control-button-disabled-opacity: 1;
    --control-button-disabled-color: var(--klc-color-ui-text-soft);
  }

  .composer__trigger-chevron {
    flex: 0 0 auto;
    color: var(--klc-color-ui-muted);
    transition: transform var(--klc-motion-dur-fast) var(--klc-motion-ease-standard);
  }

  .composer__trigger-chevron.is-open {
    transform: rotate(180deg);
  }

  .composer__reasoning-value,
  .composer__mode-value {
    min-width: 0;
    overflow: hidden;
    color: var(--klc-color-ui-text);
    font-size: var(--klc-text-12-font-size, 12px);
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>
