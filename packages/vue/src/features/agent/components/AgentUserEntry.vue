<!-- 用户条目：气泡展示文本与图片、复制与原地编辑；编辑能力只存在于这里。 -->
<template>
  <article class="agent-entry agent-entry--user" :class="{ 'agent-entry--editing': editing }">
    <div class="agent-entry__bubble">
      <form v-if="editing" class="agent-entry__editor" @submit.prevent="saveEdit">
        <div v-if="images.length || imageError" class="agent-entry__edit-attachments">
          <div v-if="images.length" class="agent-entry__images agent-entry__images--edit">
            <div v-for="(image, index) in images" :key="index" class="agent-entry__image-item">
              <img class="agent-entry__image" :src="imageContentUrl(image)" :alt="text.attachedImage" />
              <BaseButton
                class="agent-entry__image-remove"
                variant="secondary"
                size="icon-xs"
                :disabled="editPending"
                :aria-label="text.removeImage"
                @click="removeImage(index)"
              >
                <IconX aria-hidden="true" />
              </BaseButton>
            </div>
          </div>
          <BaseChip icon-only>
            <BaseButton
              class="agent-entry__add-image"
              variant="ghost"
              size="icon-xs"
              :aria-label="text.addImage"
              :disabled="!canAttachImages || editPending"
              @click="chooseEditImage"
            >
              <IconPlus aria-hidden="true" />
            </BaseButton>
          </BaseChip>
          <p v-if="imageError" class="agent-entry__edit-error" role="alert">{{ imageError }}</p>
          <input
            :ref="bindEditFileInput"
            class="agent-entry__file-input"
            type="file"
            :accept="AGENT_IMAGE_ACCEPT"
            multiple
            @change="onEditFiles"
          />
        </div>
        <BaseTextarea
          :ref="bindEditInput"
          v-model="editDraft"
          live
          class="agent-entry__edit-input"
          :min-rows="1"
          :max-rows="12"
          :aria-label="text.editMessage"
          :disabled="editPending"
          @keydown="editKeydown"
        />
        <p v-if="editError" class="agent-entry__edit-error" role="alert">{{ editError }}</p>
        <div class="agent-entry__editor-actions">
          <BaseTooltip :content="text.cancel" placement="top">
            <BaseButton
              variant="ghost"
              size="icon-sm"
              :aria-label="text.cancel"
              :disabled="editPending"
              @click="cancelEdit"
            >
              <IconX aria-hidden="true" />
            </BaseButton>
          </BaseTooltip>
          <BaseTooltip :content="text.send" placement="top">
            <BaseButton
              type="submit"
              size="icon-xs"
              class="agent-entry__edit-send"
              :aria-label="text.saveAndSend"
              :disabled="!canSaveEdit"
              :aria-busy="editPending"
            >
              <IconLoader2
                v-if="editPending"
                class="agent-entry__spinner klc-spin"
                aria-hidden="true"
              />
              <IconArrowUp v-else aria-hidden="true" />
            </BaseButton>
          </BaseTooltip>
        </div>
      </form>
      <template v-else>
        <div v-if="userImages.length" class="agent-entry__images">
          <img
            v-for="(image, index) in userImages"
            :key="index"
            class="agent-entry__image"
            :src="imageContentUrl(image)"
            :alt="text.attachedImage"
          />
        </div>
        <p v-if="userText" class="agent-entry__content">{{ userText }}</p>
      </template>
    </div>

    <div v-if="!editing" class="agent-entry__actions">
      <BaseTooltip :content="copyLabel" placement="bottom">
        <BaseButton
          variant="ghost"
          size="icon-sm"
          :data-status="copyStatus"
          :class="{
            'agent-entry__copy--copied': copyStatus === 'copied',
            'agent-entry__copy--failed': copyStatus === 'failed',
          }"
          :aria-label="copyLabel"
          @click="copy"
        >
          <IconCheck v-if="copyStatus === 'copied'" aria-hidden="true" />
          <IconAlertTriangle v-else-if="copyStatus === 'failed'" aria-hidden="true" />
          <IconCopy v-else aria-hidden="true" />
        </BaseButton>
      </BaseTooltip>
      <BaseTooltip v-if="canEdit" :content="text.editMessage" placement="bottom">
        <BaseButton
          variant="ghost"
          size="icon-sm"
          :disabled="actionsDisabled"
          :aria-label="text.editMessage"
          @click="beginEdit"
        >
          <IconPencil aria-hidden="true" />
        </BaseButton>
      </BaseTooltip>
    </div>
  </article>
</template>

<script setup lang="ts">
  import './agent-entry.css'

  import { contentText } from '@earendil-works/pi-ai'
  import BaseChip from '@vue-src/components/common/BaseChip.vue'
  import BaseButton from '@vue-src/components/common/button/BaseButton.vue'
  import BaseTextarea from '@vue-src/components/common/form/BaseTextarea.vue'
  import BaseTooltip from '@vue-src/components/common/overlay/BaseTooltip.vue'
  import {
    IconAlertTriangle,
    IconArrowUp,
    IconCheck,
    IconCopy,
    IconLoader2,
    IconPencil,
    IconPlus,
    IconX,
  } from '@vue-src/icons/index.js'
  import { computed, ref } from 'vue'
  import type { EntryRecord, ImageContent } from '../agent-contracts.js'
  import { type AgentLocale, getAgentCopy } from '../agent-copy/index.js'
  import { AGENT_IMAGE_ACCEPT } from '../image-draft/types.js'
  import { imageContentUrl } from '../image-utils.js'
  import { useMessageEdit } from '../message-edit/impl/use-message-edit.js'
  import type { EditMessageAction } from '../message-edit/types.js'
  import { userEntryContent } from './impl/use-agent-transcript.js'
  import { useMessageCopy } from './use-message-copy.js'

  const props = defineProps<{
    entry: EntryRecord
    locale: AgentLocale
    actionsDisabled: boolean
    canAttachImages: boolean
    editAction?: EditMessageAction
  }>()

  const text = computed(() => getAgentCopy(props.locale))
  const content = computed(() => userEntryContent(props.entry))
  const userText = computed(() => contentText(content.value))
  const userImages = computed(() =>
    content.value.filter((part): part is ImageContent => part.type === 'image'),
  )
  const editFileInput = ref<HTMLInputElement | null>(null)
  const { status: copyStatus, copy } = useMessageCopy(() => userText.value)
  const {
    editing,
    draft: editDraft,
    images,
    imageError,
    addImages,
    removeImage,
    pending: editPending,
    error: editError,
    input: editInput,
    canEdit,
    canSave: canSaveEdit,
    begin: beginEdit,
    cancel: cancelEdit,
    save: saveEdit,
    keydown: editKeydown,
  } = useMessageEdit({
    target: () => ({ entryId: props.entry.id, content: content.value }),
    disabled: () => props.actionsDisabled,
    action: () => props.editAction,
    failureText: () => text.value.editFailed,
    canAttachImages: () => props.canAttachImages,
    copy: () => text.value,
  })

  /** BaseTextarea 暴露原生元素（el），供编辑逻辑聚焦与选区操作。 */
  function bindEditInput(instance: unknown): void {
    if (instance instanceof HTMLTextAreaElement) {
      editInput.value = instance
      return
    }
    if (typeof instance === 'object' && instance !== null && 'el' in instance) {
      editInput.value = instance.el instanceof HTMLTextAreaElement ? instance.el : null
      return
    }
    editInput.value = null
  }

  /** 文件输入挂在原生元素上，供选择图片按钮触发系统文件选择。 */
  function bindEditFileInput(instance: unknown): void {
    editFileInput.value = instance instanceof HTMLInputElement ? instance : null
  }

  /** 打开系统文件选择。 */
  function chooseEditImage(): void {
    editFileInput.value?.click()
  }

  /** 读取编辑表单中选择的图片文件并交给图片草稿。 */
  function onEditFiles(event: Event): void {
    const input = event.target
    if (!(input instanceof HTMLInputElement) || input.files === null) return
    const files = Array.from(input.files)
    input.value = ''
    if (files.length > 0) void addImages(files)
  }

  // 图标按钮的无障碍名称随复制反馈状态变化。
  const copyLabel = computed(() =>
    copyStatus.value === 'copied'
      ? text.value.copiedMessage
      : copyStatus.value === 'failed'
        ? text.value.copyFailed
        : text.value.copyMessage,
  )
</script>
