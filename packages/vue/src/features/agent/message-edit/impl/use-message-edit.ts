// 管理用户条目的原地编辑草稿、焦点与异步提交；提交失败保留草稿供用户再次发送。
import { contentText, type ImageContent } from '@earendil-works/pi-ai'
import { computed, nextTick, ref, watch } from 'vue'
import type { AgentUserContent } from '../../agent-contracts.js'
import { useImageDraft } from '../../image-draft/impl/useImageDraft.js'
import type { MessageEditOptions } from '../types.js'

/** 为单条用户条目创建编辑状态，只有服务端接受后才退出编辑。 */
export function useMessageEdit(options: MessageEditOptions) {
  const editing = ref(false)
  const draft = ref('')
  const pending = ref(false)
  const error = ref('')
  const input = ref<HTMLTextAreaElement | null>(null)
  const imageDraft = useImageDraft({
    copy: options.copy,
    canAttach: options.canAttachImages,
  })
  const canEdit = computed(() => Boolean(options.action()))
  const canSave = computed(
    () =>
      canEdit.value &&
      !options.disabled() &&
      !pending.value &&
      (Boolean(draft.value.trim()) || imageDraft.images.value.length > 0),
  )

  /** 从已发送内容创建草稿，并在输入框挂载后聚焦。 */
  async function begin(): Promise<void> {
    if (!canEdit.value || options.disabled() || pending.value) return
    const content = options.target().content
    draft.value = contentText(content)
    const images = content.filter((part): part is ImageContent => part.type === 'image')
    imageDraft.replace(images)
    error.value = ''
    editing.value = true
    await nextTick()
    input.value?.focus()
  }

  /** 丢弃本地草稿；进行中的提交不能被取消按钮伪装为撤销。 */
  function cancel(): void {
    if (pending.value) return
    editing.value = false
    error.value = ''
    imageDraft.clear()
  }

  /** 发送修改后的内容；空输入与并发点击不产生运行。 */
  async function save(): Promise<void> {
    const action = options.action()
    if (!canSave.value || !action) return
    pending.value = true
    error.value = ''
    try {
      const text = draft.value.trim()
      const content: AgentUserContent = [
        ...(text ? [{ type: 'text' as const, text }] : []),
        ...imageDraft.images.value,
      ]
      await action(options.target().entryId, content)
      editing.value = false
      imageDraft.clear()
    } catch (failure) {
      error.value = failure instanceof Error ? failure.message : options.failureText()
    } finally {
      pending.value = false
    }
  }

  /** 支持 Escape 取消和 Ctrl/⌘ Enter 提交，输入法组合期间保留原生按键。 */
  function keydown(event: KeyboardEvent): void {
    if (event.isComposing) return
    if (event.key === 'Escape') {
      event.preventDefault()
      cancel()
    } else if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault()
      void save()
    }
  }

  // 读取结果替换时，旧草稿不能绑定到新的条目。
  watch(() => options.target().entryId, cancel)
  return {
    editing,
    draft,
    images: imageDraft.images,
    imageError: imageDraft.error,
    addImages: imageDraft.addFiles,
    removeImage: imageDraft.remove,
    pending,
    error,
    input,
    canEdit,
    canSave,
    begin,
    cancel,
    save,
    keydown,
  }
}
