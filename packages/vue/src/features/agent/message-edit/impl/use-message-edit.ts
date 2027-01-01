// 管理用户条目的原地编辑草稿、异步提交与取消；草稿以有序内容 part 为唯一状态。
import { computed, ref, watch } from 'vue'
import type { AgentUserContent } from '../../agent-contracts.js'
import { useUserContentDraft } from '../../user-content/impl/use-user-content-draft.js'
import type { MessageEditOptions } from '../types.js'

/** 为单条用户条目创建编辑状态，只有服务端接受后才退出编辑。 */
export function useMessageEdit(options: MessageEditOptions) {
  const editing = ref(false)
  const pending = ref(false)
  const error = ref('')
  const draft = useUserContentDraft({
    copy: options.copy,
    canAttach: options.canAttachImages,
  })
  const canEdit = computed(() => Boolean(options.action()))
  const canSave = computed(
    () => canEdit.value && !options.disabled() && !pending.value && draft.content.value.length > 0,
  )

  /** 从已发送内容恢复完整有序草稿。 */
  async function begin(): Promise<void> {
    if (!canEdit.value || options.disabled() || pending.value) return
    draft.replace(options.target().content)
    error.value = ''
    editing.value = true
  }

  /** 丢弃本地草稿；进行中的提交不能被取消按钮伪装为撤销。 */
  function cancel(): void {
    if (pending.value) return
    editing.value = false
    error.value = ''
    draft.clear()
  }

  /** 发送修改后的内容；空输入与并发点击不产生运行。 */
  async function save(): Promise<void> {
    const action = options.action()
    if (!canSave.value || !action) return
    pending.value = true
    error.value = ''
    try {
      const content: AgentUserContent = draft.content.value
      await action(options.target().entryId, content)
      editing.value = false
      draft.clear()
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
    parts: draft.parts,
    imageError: draft.error,
    updateText: draft.updateText,
    addImages: draft.addFiles,
    removePart: draft.removePart,
    pending,
    error,
    canEdit,
    canSave,
    begin,
    cancel,
    save,
    keydown,
  }
}
