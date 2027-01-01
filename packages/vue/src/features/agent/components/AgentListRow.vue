<!--
  可编辑列表行：空闲、重命名、删除确认三态共用同一行结构与行高。
  行的展示模式由调用方统一维护，本组件只负责渲染、校验与受控聚焦。
-->
<template>
  <li class="agent-list-row" :class="{ 'is-active': active, 'is-editing': mode !== 'idle' }">
    <form v-if="mode === 'rename'" class="agent-list-row__editor" @submit.prevent="submitRename">
      <BaseInput
        ref="renameInput"
        v-model="draft"
        live
        variant="inline"
        autocomplete="off"
        :placeholder="renamePlaceholder"
        :aria-label="renameLabel"
        :aria-invalid="invalid ? 'true' : undefined"
        @keydown.escape.stop.prevent="emit('cancel')"
      />
      <BaseTooltip :content="text.confirm" placement="bottom">
        <BaseButton
          type="submit"
          variant="ghost"
          size="icon-sm"
          :aria-label="text.confirm"
          :disabled="!canSubmit"
        >
          <IconCheck aria-hidden="true" />
        </BaseButton>
      </BaseTooltip>
      <BaseTooltip :content="text.cancel" placement="bottom">
        <BaseButton
          variant="ghost"
          size="icon-sm"
          :aria-label="text.cancel"
          @click="emit('cancel')"
        >
          <IconX aria-hidden="true" />
        </BaseButton>
      </BaseTooltip>
    </form>

    <div
      v-else-if="mode === 'delete'"
      class="agent-list-row__confirm"
      role="group"
      :aria-label="confirmLabel"
      @keydown.escape.stop.prevent="emit('cancel')"
    >
      <BaseButton ref="cancelButton" variant="link" size="xs" @click="emit('cancel')">
        {{ text.cancel }}
      </BaseButton>
      <BaseButton size="xs" variant="link-danger" @click="confirmDelete">
        {{ confirmLabel }}
      </BaseButton>
    </div>

    <template v-else>
      <BaseButton
        variant="ghost"
        size="default"
        shape="square"
        block
        :aria-current="active ? 'true' : undefined"
        @click="emit('select')"
      >
        <span class="agent-list-row__label"><slot /></span>
      </BaseButton>
      <div v-if="$slots.actions" class="agent-list-row__actions">
        <slot name="actions" />
      </div>
    </template>
  </li>
</template>

<script setup lang="ts">
  import './agent-row/impl/agent-list-row.css'

  import BaseButton from '@vue-src/components/common/button/BaseButton.vue'
  import BaseInput from '@vue-src/components/common/form/BaseInput.vue'
  import BaseTooltip from '@vue-src/components/common/overlay/BaseTooltip.vue'
  import { IconCheck, IconX } from '@vue-src/icons/index.js'
  import type { AgentLocale } from '../agent-copy/index.js'
  import { useAgentListRow } from './agent-row/impl/useAgentListRow.js'
  import type { AgentListRowMode } from './agent-row/types.js'

  const props = withDefaults(
    defineProps<{
      /** 当前展示模式；编辑态由调用方的唯一编辑目标驱动。 */
      mode: AgentListRowMode
      /** 是否为列表的当前选中项。 */
      active?: boolean
      /** 界面语言，决定行内按钮文案。 */
      locale: AgentLocale
      /** 重命名输入的可访问名称。 */
      renameLabel: string
      /** 重命名输入的空态提示。 */
      renamePlaceholder?: string
      /** 重命名是否处于校验失败态。 */
      invalid?: boolean
      /** 删除操作的名称，同时作为确认按钮文案。 */
      confirmLabel: string
    }>(),
    { active: false, renamePlaceholder: '', invalid: false },
  )

  const draft = defineModel<string>('draft', { required: true })
  const emit = defineEmits<{
    select: []
    submit: [title: string]
    delete: []
    cancel: []
  }>()

  const { text, canSubmit, submitRename, confirmDelete } = useAgentListRow(props, draft, {
    submit: (title) => emit('submit', title),
    delete: () => emit('delete'),
    cancel: () => emit('cancel'),
  })
</script>
