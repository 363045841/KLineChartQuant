<!--
  浏览器 Agent 宿主：使用文档级客户端渲染工作区，容器与开合由侧边面板壳负责。
  只有当前活动图表标签会绑定 Agent 上下文，避免多个标签争夺同一份上下文。
-->
<template>
  <AgentWorkspace
    v-if="client"
    :client="client"
    :panel-side="panelSide"
    @close="emit('close')"
  />
  <p v-else-if="error" role="alert">{{ error }}</p>
</template>

<script setup lang="ts">
  import { inject, onMounted, shallowRef } from 'vue'
  import type { AgentClient } from '@vue-src/features/agent/agent-contracts.js'
  import { toAgentErrorView } from '@vue-src/features/agent/agent-error-view.js'
  import { AGENT_SETTINGS } from '@vue-src/features/agent/workspace/impl/useAgentSettings.js'
  import AgentWorkspace from '../../features/agent/components/AgentWorkspace.vue'
  import type { SidePanelSide } from '../../features/side-panel/types.js'

  defineProps<{ panelSide: SidePanelSide }>()
  const emit = defineEmits<{ close: [] }>()

  const settings = inject(AGENT_SETTINGS)
  if (!settings) throw new Error('Agent settings are not provided')
  const client = shallowRef<AgentClient>()
  const error = shallowRef('')

  onMounted(async () => {
    try {
      client.value = await settings.client()
    } catch (cause) {
      error.value = toAgentErrorView(cause).message
    }
  })
</script>
