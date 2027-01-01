<!-- 复制反馈按钮：统一复制、成功/失败图标与状态色，供用户与助手条目共用。 -->
<template>
  <BaseTooltip :content="label" placement="bottom">
    <AgentIconButton :icon="icon" :tone="tone" :label="label" @click="copyToClipboard" />
  </BaseTooltip>
</template>

<script setup lang="ts">
  import BaseTooltip from '@vue-src/components/common/overlay/BaseTooltip.vue'
  import { IconAlertTriangle, IconCheck, IconCopy } from '@vue-src/icons/index.js'
  import { computed } from 'vue'
  import { type AgentLocale, getAgentCopy } from '../agent-copy/index.js'
  import AgentIconButton from './AgentIconButton.vue'
  import { useMessageCopy } from './use-message-copy.js'

  const props = defineProps<{
    /** 当前需要复制的正文；随内容更新。 */
    text: string
    locale: AgentLocale
  }>()

  const { status, copy: copyToClipboard } = useMessageCopy(() => props.text)
  const copy = computed(() => getAgentCopy(props.locale))
  const label = computed(() =>
    status.value === 'copied'
      ? copy.value.copiedMessage
      : status.value === 'failed'
        ? copy.value.copyFailed
        : copy.value.copyMessage,
  )
  const icon = computed(() =>
    status.value === 'copied'
      ? IconCheck
      : status.value === 'failed'
        ? IconAlertTriangle
        : IconCopy,
  )
  const tone = computed<'default' | 'success' | 'danger'>(() =>
    status.value === 'copied' ? 'success' : status.value === 'failed' ? 'danger' : 'default',
  )
</script>
