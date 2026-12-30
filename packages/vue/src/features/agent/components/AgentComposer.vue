<template>
  <div
    class="composer__input agent-raised-surface"
    @paste="onPaste"
    @dragover.prevent
    @drop.prevent="onDrop"
  >
      <div v-if="images.length > 0 || imageError" class="composer__attachments">
        <div v-if="images.length > 0" class="composer__images">
          <div v-for="(image, index) in images" :key="index" class="composer__image-item">
            <img class="composer__image" :src="imageContentUrl(image)" :alt="text.attachedImage" />
            <BaseIconButton
              class="composer__image-remove"
              size="sm"
              :disabled="running"
              :label="text.removeImage"
              @click="emit('remove-image', index)"
            >
              <IconX aria-hidden="true" />
            </BaseIconButton>
          </div>
        </div>
        <p v-if="imagesBlocked || imageError" class="composer__error" role="alert">
          {{ imagesBlocked ? text.imageUnsupportedModel : imageError }}
        </p>
      </div>
      <BaseTextarea
        class="composer__textarea"
        live
        :model-value="draft"
        :max-rows="6"
        :placeholder="text.composerPlaceholder"
        :aria-label="text.composerPlaceholder"
        @update:model-value="emit('update:draft', $event)"
        @keydown="onKeydown"
      />
      <div class="composer__footer">
        <div class="composer__meta">
          <BaseTooltip :content="text.addImage" placement="top">
            <BaseChip
              icon-only
              class="composer__attach"
              :class="{ 'is-disabled': !canAttachImages || running }"
            >
              <BaseIconButton
                class="composer__attach-button"
                :label="text.addImage"
                :disabled="!canAttachImages || running"
                @click="chooseImage"
              >
                <IconPlus aria-hidden="true" />
              </BaseIconButton>
            </BaseChip>
          </BaseTooltip>
          <input
            ref="fileInput"
            class="composer__file-input"
            type="file"
            :accept="AGENT_IMAGE_ACCEPT"
            multiple
            @change="onFilesSelected"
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
              :class="{ 'is-open': open }"
              aria-hidden="true"
            />
          </template>
        </DropMenu>
        <BaseTooltip v-if="running" :content="text.stop" placement="top">
          <BaseIconButton
            shape="circle"
            class="composer__primary composer__primary--stop agent-primary-button"
            :label="text.stop"
            @click="emit('stop')"
          >
            <IconPlayerStopFilled aria-hidden="true" />
          </BaseIconButton>
        </BaseTooltip>
        <BaseTooltip v-else :content="text.send" placement="top">
          <BaseIconButton
            shape="circle"
            class="composer__primary agent-primary-button"
            :label="text.send"
            :disabled="(!draft.trim() && images.length === 0) || imagesBlocked"
            @click="emit('send')"
          >
            <IconArrowUp aria-hidden="true" />
          </BaseIconButton>
        </BaseTooltip>
      </div>
  </div>
</template>

<script setup lang="ts">
  import './agent-primary-button.css'
  import './agent-surface.css'
  import '@vue-src/components/common/truncate-text.css'

  import type { AgentRunMode } from '@363045841yyt/klinechart-agent-runtime'
  import BaseChip from '@vue-src/components/common/BaseChip.vue'
  import BaseIconButton from '@vue-src/components/common/button/BaseIconButton.vue'
  import BaseTextarea from '@vue-src/components/common/form/BaseTextarea.vue'
  import DropMenu, { type DropMenuGroup } from '@vue-src/components/common/menu/DropMenu.vue'
  import BaseTooltip from '@vue-src/components/common/overlay/BaseTooltip.vue'
  import {
    IconArrowUp,
    IconChevronDown,
    IconPlayerStopFilled,
    IconPlus,
    IconX,
  } from '@vue-src/icons/index.js'
  import { computed, ref } from 'vue'
  import type { ImageContent, ProviderSnapshot } from '../agent-contracts.js'
  import { type AgentLocale, getAgentCopy } from '../agent-copy/index.js'
  import { providerModelPoolGroups } from '../browser-agent/provider-settings/impl/providerModelPool.js'
  import { AGENT_IMAGE_ACCEPT } from '../image-draft/types.js'
  import { imageContentUrl } from '../image-utils.js'

  const props = defineProps<{
    draft: string
    images: readonly ImageContent[]
    canAttachImages: boolean
    imageError: string
    running: boolean
    mode: AgentRunMode
    locale: AgentLocale
    snapshot: ProviderSnapshot | null
  }>()
  const emit = defineEmits<{
    'update:draft': [value: string]
    send: []
    stop: []
    model: [providerId: string, modelId: string]
    'reasoning-effort': [value: string]
    'mode-change': [value: AgentRunMode]
    'add-images': [files: File[]]
    'remove-image': [index: number]
  }>()

  const fileInput = ref<HTMLInputElement | null>(null)
  const text = computed(() => getAgentCopy(props.locale))
  /** 模型切换为不支持图片后，已附加的图片必须先移除或换回支持的模型才能发送。 */
  const imagesBlocked = computed(() => props.images.length > 0 && !props.canAttachImages)
  /** 快照就绪前模型列表还在拉取；派生自同一次 props，不再单独传一个 loading 标志。 */
  const modelsLoading = computed(() => props.snapshot === null)
  const selectedModelSelection = computed(() => props.snapshot?.selectedModel ?? null)
  const selectedProvider = computed(() => {
    const selection = selectedModelSelection.value
    if (!selection) return null
    return (
      props.snapshot?.providers.find((provider) => provider.id === selection.providerId) ?? null
    )
  })
  const selectedModel = computed(() => {
    const selection = selectedModelSelection.value
    if (!selection) return null
    return selectedProvider.value?.models.find((model) => model.id === selection.modelId) ?? null
  })
  const hasConfiguredProvider = computed(
    () => props.snapshot?.providers.some((provider) => provider.credentialPresent) ?? false,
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

  /** 打开系统文件选择。 */
  function chooseImage(): void {
    fileInput.value?.click()
  }

  /** 读取文件选择框的图片并交给父级草稿。 */
  function onFilesSelected(event: Event): void {
    const input = event.target
    if (!(input instanceof HTMLInputElement) || input.files === null) return
    const files = Array.from(input.files)
    input.value = ''
    if (files.length > 0) emit('add-images', files)
  }

  /** 粘贴图片文件时作为附件提交，普通文本粘贴保留原行为。 */
  function onPaste(event: ClipboardEvent): void {
    if (event.clipboardData === null) return
    const files = Array.from(event.clipboardData.files)
    if (files.length === 0) return
    event.preventDefault()
    emit('add-images', files)
  }

  /** 拖入文件时作为附件提交。 */
  function onDrop(event: DragEvent): void {
    if (event.dataTransfer === null) return
    const files = Array.from(event.dataTransfer.files)
    if (files.length === 0) return
    emit('add-images', files)
  }

  function onKeydown(event: KeyboardEvent): void {
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return
    event.preventDefault()
    if (!props.running && !imagesBlocked.value && (props.draft.trim() || props.images.length > 0))
      emit('send')
  }
</script>


<style scoped>
  .composer__input {
    --composer-inset: var(--klc-space-16, 16px);

    display: flex;
    flex-direction: column;
    min-width: 0;
    margin: 0 var(--agent-gutter, 12px);
    /* 底色、圆角、边缘与深色薄光来自 .agent-raised-surface。 */
  }

  .composer__attachments {
    display: grid;
    gap: var(--klc-space-8, 8px);
    padding: var(--composer-inset) var(--composer-inset) 0;
  }

  .composer__images {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(72px, 112px));
    gap: var(--klc-space-8, 8px);
  }

  .composer__image-item {
    position: relative;
    min-width: 0;
  }

  .composer__image {
    display: block;
    width: 100%;
    height: auto;
    border: 1px solid var(--klc-color-ui-border);
    border-radius: var(--klc-radius-xs);
    object-fit: cover;
  }

  .composer__image-remove {
    position: absolute;
    top: var(--klc-space-4, 4px);
    right: var(--klc-space-4, 4px);
    --base-icon-button-background: var(--klc-color-ui-card);
  }

  .composer__error {
    margin: 0;
    color: var(--klc-color-ui-danger-text);
    font-size: var(--klc-text-12-font-size, 12px);
  }

  .composer__file-input {
    display: none;
  }

  .composer__attach.is-disabled {
    opacity: 0.55;
  }

  .composer__attach-button {
    --base-icon-button-size: 100%;
    --base-icon-button-icon-size: 64%;
    --base-icon-button-hover-bg: transparent;
    --base-icon-button-focus-bg: transparent;
  }

  /* BaseTextarea 负责自增高（field-sizing）与无拖拽手柄；这里只定制外观。
     覆盖必须带父类：primitive 默认值同为无层的单类规则，只靠加载顺序会翻转。 */
  .composer__input .composer__textarea {
    --base-textarea-padding-block: var(--composer-inset);
    --base-textarea-border: 0px;

    padding: var(--composer-inset);
    border: 0;
    border-radius: var(--agent-control-radius, var(--klc-radius-md, 8px));
    color: var(--klc-color-ui-text);
    background: transparent;
    font-size: var(--klc-text-copy-13-font-size, 13px);
    line-height: 1.5;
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

  .composer__primary--stop {
    --base-icon-button-background: var(--klc-color-ui-danger);
    --base-icon-button-focus-bg: var(--klc-color-ui-danger);
  }
</style>
