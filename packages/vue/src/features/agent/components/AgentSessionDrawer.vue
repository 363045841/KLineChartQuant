<!-- 会话列表抽屉：负责外壳、列表编排及唯一行内编辑目标。 -->
<template>
  <Transition name="agent-session-drawer">
    <div v-if="show" class="agent-session-drawer">
      <button
        type="button"
        class="agent-session-drawer__backdrop"
        :aria-label="text.closeSessions"
        @click="emit('close')"
      ></button>
      <aside
        ref="panel"
        class="agent-session-drawer__panel"
        role="dialog"
        aria-modal="true"
        :aria-label="text.sessions"
        tabindex="-1"
        @keydown.escape.stop.prevent="emit('close')"
      >
        <SidePanelHeader :title="text.sessions">
          <template #actions>
            <BaseTooltip :content="text.newSession" placement="bottom">
              <BaseButton
                variant="ghost"
                size="icon-sm"
                :aria-label="text.newSession"
                @click="emit('create')"
              >
                <IconPlus aria-hidden="true" />
              </BaseButton>
            </BaseTooltip>
            <BaseTooltip :content="text.closeSessions" placement="bottom">
              <BaseButton
                variant="ghost"
                size="icon-sm"
                :aria-label="text.closeSessions"
                @click="emit('close')"
              >
                <IconX aria-hidden="true" />
              </BaseButton>
            </BaseTooltip>
          </template>
        </SidePanelHeader>
        <p v-if="sessions.length === 0" class="agent-session-drawer__empty">
          {{ text.noSessions }}
        </p>
        <AgentRowList v-else class="agent-session-drawer__list">
          <AgentSessionRow
            v-for="session in sessions"
            :key="session.id"
            v-model:draft="renameDraft"
            :session="session"
            :active="session.id === activeSessionId"
            :mode="interaction?.sessionId === session.id ? interaction.mode : 'idle'"
            :locale="locale"
            @select="emit('select', session.id)"
            @request-rename="openRename(session)"
            @request-delete="openDelete(session)"
            @rename="emit('rename', session.id, $event)"
            @delete="emit('delete', session.id)"
            @cancel="closeInteraction"
          />
        </AgentRowList>
      </aside>
    </div>
  </Transition>
</template>

<script setup lang="ts">
  import BaseButton from '@vue-src/components/common/button/BaseButton.vue'
  import BaseTooltip from '@vue-src/components/common/overlay/BaseTooltip.vue'
  import { IconPlus, IconX } from '@vue-src/icons/index.js'
  import SidePanelHeader from '../../side-panel/SidePanelHeader.vue'
  import type { AgentSessionView } from '../agent-contracts.js'
  import type { AgentLocale } from '../agent-copy/index.js'
  import AgentRowList from './AgentRowList.vue'
  import AgentSessionRow from './AgentSessionRow.vue'
  import { useAgentSessionDrawer } from './agent-session/impl/useAgentSessionDrawer.js'

  const props = defineProps<{
    show: boolean
    sessions: AgentSessionView[]
    activeSessionId: string | null
    locale: AgentLocale
  }>()
  const emit = defineEmits<{
    close: []
    create: []
    select: [sessionId: string]
    rename: [sessionId: string, title: string]
    delete: [sessionId: string]
  }>()
  const { text, panel, interaction, renameDraft, openRename, openDelete, closeInteraction } =
    useAgentSessionDrawer(props)
</script>


<style scoped>
  .agent-session-drawer {
    position: absolute;
    inset: 0;
    z-index: var(--agent-z-drawer, 10);
  }

  .agent-session-drawer__backdrop {
    position: absolute;
    inset: 0;
    padding: 0;
    border: 0;
    background: var(--klc-color-agent-backdrop);
    cursor: pointer;
  }

  .agent-session-drawer__panel {
    position: relative;
    z-index: var(--agent-z-bar, 1);
    width: min(280px, 82%);
    height: 100%;
    min-width: 0;
    display: flex;
    flex-direction: column;
    border-right: 1px solid var(--klc-color-ui-border);
    background: var(--klc-color-ui-surface);
    box-shadow: 12px 0 32px var(--klc-color-agent-panel-shadow);
    outline: none;
  }

  .agent-session-drawer__empty {
    flex: 1;
    margin: 0;
    padding: 24px 16px;
    color: var(--klc-color-ui-muted);
    font-size: var(--klc-text-12-font-size, 12px);
    text-align: center;
  }

  .agent-session-drawer__list {
    flex: 1 1 auto;
    min-height: 0;
    padding: 0 6px 6px;
    overflow-y: auto;
  }

  .agent-session-drawer-enter-active,
  .agent-session-drawer-leave-active {
    transition: opacity var(--klc-motion-dur-base) var(--klc-motion-ease-standard);
  }

  .agent-session-drawer-enter-from,
  .agent-session-drawer-leave-to {
    opacity: 0;
  }

  .agent-session-drawer-enter-active .agent-session-drawer__panel,
  .agent-session-drawer-leave-active .agent-session-drawer__panel {
    transition: transform var(--klc-motion-dur-slow) var(--klc-motion-ease-standard);
  }

  .agent-session-drawer-enter-from .agent-session-drawer__panel,
  .agent-session-drawer-leave-to .agent-session-drawer__panel {
    transform: translateX(-100%);
  }

</style>
