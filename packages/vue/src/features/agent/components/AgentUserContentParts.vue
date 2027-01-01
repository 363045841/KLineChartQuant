<!-- 用户内容展示：严格按 part 顺序渲染文本段落与相邻图片组。 -->
<template>
  <div class="agent-user-content">
    <template v-for="group in groups" :key="userContentGroupKey(group)">
      <p v-if="group.kind === 'text' && group.text" class="agent-user-content__text">{{ group.text }}</p>
      <div v-else-if="group.kind === 'images'" class="agent-user-content__images">
        <img
          v-for="entry in group.entries"
          :key="entry.partIndex"
          class="agent-user-content__image"
          :src="imageContentUrl(entry.image)"
          :alt="text.attachedImage"
        />
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
  import '@vue-src/features/agent/user-content/impl/user-content.css'

  import { computed } from 'vue'
  import type { AgentUserContent } from '../agent-contracts.js'
  import { type AgentLocale, getAgentCopy } from '../agent-copy/index.js'
  import {
    groupUserContent,
    imageContentUrl,
    userContentGroupKey,
  } from '../user-content/impl/user-content.js'

  const props = defineProps<{
    content: AgentUserContent
    locale: AgentLocale
  }>()

  const text = computed(() => getAgentCopy(props.locale))
  const groups = computed(() => groupUserContent(props.content))
</script>
