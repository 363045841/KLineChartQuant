<!-- 会话行：把会话字段适配到共享可编辑行，结构、样式与行内交互全部由 AgentListRow 提供。 -->
<template>
  <AgentListRow
    v-model:draft="draft"
    :mode="mode"
    :active="active"
    :locale="locale"
    :rename-label="text.sessionNamePrompt"
    :confirm-label="text.deleteSession"
    @select="emit('select')"
    @submit="submitRename"
    @delete="confirmDelete"
    @cancel="emit('cancel')"
  >
    {{ session.title }}
    <template #actions>
      <BaseTooltip :content="text.renameSession" placement="bottom">
        <BaseButton
          variant="ghost"
          size="icon-sm"
          :aria-label="`${text.renameSession}: ${session.title}`"
          @click="emit('requestRename')"
        >
          <IconPencil aria-hidden="true" />
        </BaseButton>
      </BaseTooltip>
      <BaseTooltip :content="text.deleteSession" placement="bottom">
        <BaseButton
          variant="destructive"
          size="icon-sm"
          :aria-label="`${text.deleteSession}: ${session.title}`"
          @click="emit('requestDelete')"
        >
          <IconTrash aria-hidden="true" />
        </BaseButton>
      </BaseTooltip>
    </template>
  </AgentListRow>
</template>

<script setup lang="ts">
  import BaseButton from '@vue-src/components/common/button/BaseButton.vue'
  import BaseTooltip from '@vue-src/components/common/overlay/BaseTooltip.vue'
  import { IconPencil, IconTrash } from '@vue-src/icons/index.js'
  import type { AgentSessionView } from '../agent-contracts.js'
  import type { AgentLocale } from '../agent-copy/index.js'
  import AgentListRow from './AgentListRow.vue'
  import type { AgentListRowMode } from './agent-row/types.js'
  import { useAgentSessionRow } from './agent-session/impl/useAgentSessionRow.js'

  const props = defineProps<{
    session: AgentSessionView
    active: boolean
    mode: AgentListRowMode
    locale: AgentLocale
  }>()
  const draft = defineModel<string>('draft', { required: true })
  const emit = defineEmits<{
    select: []
    requestRename: []
    requestDelete: []
    rename: [title: string]
    delete: []
    cancel: []
  }>()
  const { text, submitRename, confirmDelete } = useAgentSessionRow(props, {
    rename: (title) => emit('rename', title),
    delete: () => emit('delete'),
    cancel: () => emit('cancel'),
  })
</script>
