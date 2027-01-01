<!-- Agent 面板头部：左侧开关对话列表抽屉，右侧提供新建会话、模型设置与关闭面板。 -->
<template>
  <SidePanelHeader class="agent-header">
    <template #default>
      <BaseTooltip :content="sessionsToggleLabel" placement="bottom">
        <BaseButton
          class="agent-header__sessions-toggle"
          variant="ghost"
          size="icon-sm"
          data-testid="agent-sessions-toggle"
          :aria-label="sessionsToggleLabel"
          aria-haspopup="dialog"
          :aria-expanded="sessionsOpen"
          :disabled="!available"
          @click="emit('toggle-sessions')"
        >
          <IconMenu2 aria-hidden="true" />
        </BaseButton>
      </BaseTooltip>

    </template>
    <template #actions>
        <BaseTooltip :content="text.newSession" placement="bottom">
          <BaseButton
            variant="ghost"
            size="icon-sm"
            :aria-label="text.newSession"
            :disabled="!available"
            @click="emit('create')"
          >
            <IconPlus aria-hidden="true" />
          </BaseButton>
        </BaseTooltip>
        <BaseTooltip :content="text.settings" placement="bottom">
          <BaseButton variant="ghost" size="icon-sm" :aria-label="text.settings" @click="emit('settings')">
            <IconSettings aria-hidden="true" />
          </BaseButton>
        </BaseTooltip>
        <BaseTooltip :content="text.closePanel" placement="bottom">
          <BaseButton
            variant="ghost"
            size="icon-sm"
            data-testid="agent-panel-close"
            :aria-label="text.closePanel"
            @click="emit('close')"
          >
            <IconChevronLeft v-if="panelSide === 'left'" aria-hidden="true" />
            <IconChevronRight v-else aria-hidden="true" />
          </BaseButton>
        </BaseTooltip>
    </template>
  </SidePanelHeader>
</template>

<script setup lang="ts">
  import BaseButton from '@vue-src/components/common/button/BaseButton.vue'
  import BaseTooltip from '@vue-src/components/common/overlay/BaseTooltip.vue'
  import {
    IconChevronLeft,
    IconChevronRight,
    IconMenu2,
    IconPlus,
    IconSettings,
  } from '@vue-src/icons/index.js'
  import { computed } from 'vue'
  import SidePanelHeader from '../../side-panel/SidePanelHeader.vue'
  import type { SidePanelSide } from '../../side-panel/types.js'
  import { type AgentLocale, getAgentCopy } from '../agent-copy/index.js'

  const props = withDefaults(
    defineProps<{
      locale: AgentLocale
      sessionsOpen: boolean
      panelSide?: SidePanelSide
      /** 运行时可用时才允许操作会话；不可用时仅保留设置与关闭入口。 */
      available?: boolean
    }>(),
    { panelSide: 'right', available: true },
  )

  const emit = defineEmits<{
    create: []
    'toggle-sessions': []
    settings: []
    close: []
  }>()

  const text = computed(() => getAgentCopy(props.locale))
  // 开关按钮的提示文案随抽屉状态在展开/收起之间切换。
  const sessionsToggleLabel = computed(() =>
    props.sessionsOpen ? text.value.closeSessions : text.value.openSessions,
  )
</script>
