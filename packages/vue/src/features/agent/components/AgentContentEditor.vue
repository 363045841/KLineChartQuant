<!-- 有序用户内容编辑器：按 part 顺序渲染文本输入与图片块，粘贴/拖拽文件直接追加为图片 part。 -->
<template>
  <div
    class="agent-content-editor"
    @paste="onPaste"
    @dragover.prevent
    @drop.prevent="onDrop"
  >
    <template v-for="group in groups" :key="userContentGroupKey(group)">
      <div v-if="group.kind === 'text'" class="agent-content-editor__text">
        <BaseTextarea
          :ref="(instance) => bindTextarea(group.partIndex, instance)"
          live
          :variant="textareaVariant"
          :model-value="group.text"
          :min-rows="minRows"
          :max-rows="maxRows"
          :placeholder="group.partIndex === firstTextPartIndex ? placeholder : undefined"
          :aria-label="ariaLabel"
          :disabled="disabled"
          @update:model-value="onTextUpdate(group.partIndex, $event)"
          @keydown="emit('keydown', $event)"
        />
      </div>
      <div v-else class="agent-user-content__images">
        <div
          v-for="entry in group.entries"
          :key="entry.partIndex"
          class="agent-user-content__image-item"
        >
          <img
            class="agent-user-content__image"
            :src="imageContentUrl(entry.image)"
            :alt="text.attachedImage"
          />
          <BaseButton
            class="agent-user-content__remove"
            variant="secondary"
            size="icon-xs"
            :disabled="disabled"
            :aria-label="text.removeImage"
            @click="emit('remove-part', entry.partIndex)"
          >
            <IconX aria-hidden="true" />
          </BaseButton>
        </div>
      </div>
    </template>
    <p v-if="error" class="agent-user-content__error" role="alert">{{ error }}</p>
  </div>
</template>

<script setup lang="ts">
  import '@vue-src/features/agent/user-content/impl/user-content.css'

  import BaseButton from '@vue-src/components/common/button/BaseButton.vue'
  import BaseTextarea from '@vue-src/components/common/form/BaseTextarea.vue'
  import { IconX } from '@vue-src/icons/index.js'
  import { computed } from 'vue'
  import { type AgentLocale, getAgentCopy } from '../agent-copy/index.js'
  import {
    groupUserContent,
    imageContentUrl,
    userContentGroupKey,
  } from '../user-content/impl/user-content.js'
  import type { UserContentPart } from '../user-content/types.js'

  const props = withDefaults(
    defineProps<{
      /** 有序内容 part 列表；空文本 part 仅作为输入入口存在。 */
      parts: readonly UserContentPart[]
      locale: AgentLocale
      error?: string
      disabled?: boolean
      textareaVariant?: 'default' | 'underline' | 'plain'
      minRows?: number
      maxRows?: number
      placeholder?: string
      ariaLabel?: string
    }>(),
    {
      error: '',
      disabled: false,
      textareaVariant: 'default',
      minRows: 1,
      maxRows: 12,
      placeholder: undefined,
      ariaLabel: undefined,
    },
  )
  const emit = defineEmits<{
    'update-text': [partIndex: number, text: string]
    'remove-part': [partIndex: number]
    'add-files': [files: File[]]
    keydown: [event: KeyboardEvent]
  }>()

  const text = computed(() => getAgentCopy(props.locale))
  const groups = computed(() => groupUserContent(props.parts))
  const firstTextPartIndex = computed(() => props.parts.findIndex((part) => part.type === 'text'))
  const textareas = new Map<number, { focus(): void }>()

  /** 收集可聚焦的 BaseTextarea 实例，用于编辑态聚焦首个文本入口。 */
  function bindTextarea(partIndex: number, instance: unknown): void {
    if (isFocusable(instance)) {
      textareas.set(partIndex, instance)
      return
    }
    textareas.delete(partIndex)
  }

  /** 判定模板 ref 是否暴露了 focus 方法。 */
  function isFocusable(value: unknown): value is { focus(): void } {
    return (
      typeof value === 'object' &&
      value !== null &&
      'focus' in value &&
      typeof value.focus === 'function'
    )
  }

  /** 把文本输入事件映射回对应 part 下标。 */
  function onTextUpdate(partIndex: number, value: string): void {
    emit('update-text', partIndex, value)
  }

  /** 粘贴文件时转为图片 part；普通文本粘贴保持原生行为。 */
  function onPaste(event: ClipboardEvent): void {
    if (props.disabled) return
    const files = Array.from(event.clipboardData?.files ?? [])
    if (files.length === 0) return
    event.preventDefault()
    emit('add-files', files)
  }

  /** 拖入文件时转为图片 part。 */
  function onDrop(event: DragEvent): void {
    if (props.disabled) return
    const files = Array.from(event.dataTransfer?.files ?? [])
    if (files.length === 0) return
    emit('add-files', files)
  }

  /** 聚焦排在最前的文本 part。 */
  function focusFirst(): void {
    const first = [...textareas.entries()].sort(([left], [right]) => left - right)[0]
    first?.[1].focus()
  }

  defineExpose({ focusFirst })
</script>
