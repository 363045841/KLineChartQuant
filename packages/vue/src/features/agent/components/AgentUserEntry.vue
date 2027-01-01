<!-- 用户条目：按有序内容 part 展示文本与图片、复制与原地编辑；编辑能力只存在于这里。 -->
<template>
  <article class="agent-entry agent-entry--user" :class="{ 'agent-entry--editing': editing }">
    <div class="agent-entry__bubble">
      <form v-if="editing" class="agent-entry__editor" @submit.prevent="saveEdit">
        <AgentContentEditor
          ref="editEditor"
          :parts="editParts"
          :locale="locale"
          :error="editImageError"
          :disabled="editPending"
          :max-rows="12"
          :aria-label="text.editMessage"
          @update-text="updateEditText"
          @remove-part="removeEditPart"
          @add-files="addEditImages"
          @keydown="editKeydown"
        />
        <p v-if="editError" class="agent-user-content__error" role="alert">{{ editError }}</p>
        <div class="agent-entry__editor-actions">
          <AgentImagePickerButton
            :locale="locale"
            :disabled="!canAttachImages || editPending"
            @add-files="addEditImages"
          />
          <div class="agent-entry__editor-submit">
            <BaseTooltip :content="text.cancel" placement="top">
              <AgentIconButton
                :icon="IconX"
                :label="text.cancel"
                :disabled="editPending"
                @click="cancelEdit"
              />
            </BaseTooltip>
            <BaseTooltip :content="text.send" placement="top">
              <AgentSendButton
                type="submit"
                :loading="editPending"
                :label="text.saveAndSend"
                :disabled="!canSaveEdit"
              />
            </BaseTooltip>
          </div>
        </div>
      </form>
      <AgentUserContentParts v-else :content="content" :locale="locale" />
    </div>

    <div v-if="!editing" class="agent-entry__actions">
      <AgentCopyButton :text="userText" :locale="locale" />
      <BaseTooltip v-if="canEdit" :content="text.editMessage" placement="bottom">
        <AgentIconButton
          :icon="IconPencil"
          :label="text.editMessage"
          :disabled="actionsDisabled"
          @click="startEdit"
        />
      </BaseTooltip>
    </div>
  </article>
</template>

<script setup lang="ts">
  import './agent-entry.css'

  import BaseTooltip from '@vue-src/components/common/overlay/BaseTooltip.vue'
  import { IconPencil, IconX } from '@vue-src/icons/index.js'
  import { computed, nextTick, ref } from 'vue'
  import type { EntryRecord } from '../agent-contracts.js'
  import { type AgentLocale, getAgentCopy } from '../agent-copy/index.js'
  import { useMessageEdit } from '../message-edit/impl/use-message-edit.js'
  import type { EditMessageAction } from '../message-edit/types.js'
  import AgentContentEditor from './AgentContentEditor.vue'
  import AgentCopyButton from './AgentCopyButton.vue'
  import AgentIconButton from './AgentIconButton.vue'
  import AgentImagePickerButton from './AgentImagePickerButton.vue'
  import AgentSendButton from './AgentSendButton.vue'
  import AgentUserContentParts from './AgentUserContentParts.vue'
  import { userEntryContent, userEntryText } from './impl/use-agent-transcript.js'

  const props = defineProps<{
    entry: EntryRecord
    locale: AgentLocale
    actionsDisabled: boolean
    canAttachImages: boolean
    editAction?: EditMessageAction
  }>()

  const text = computed(() => getAgentCopy(props.locale))
  const content = computed(() => userEntryContent(props.entry))
  const userText = computed(() => userEntryText(props.entry))
  const editEditor = ref<InstanceType<typeof AgentContentEditor> | null>(null)
  const {
    editing,
    parts: editParts,
    imageError: editImageError,
    updateText: updateEditText,
    addImages: addEditImages,
    removePart: removeEditPart,
    pending: editPending,
    error: editError,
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

  /** 开始编辑并在表单挂载后聚焦首个文本 part。 */
  async function startEdit(): Promise<void> {
    await beginEdit()
    await nextTick()
    editEditor.value?.focusFirst()
  }
</script>
