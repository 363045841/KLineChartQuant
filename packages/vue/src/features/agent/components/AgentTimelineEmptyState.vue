<!-- 时间线空态：引导文案与快捷提问按钮。 -->
<template>
  <section class="empty-state">
    <h2>{{ text.emptyTitle }}</h2>
    <p>{{ text.emptyBody }}</p>
    <div class="empty-state__prompts">
      <BaseButton
        v-for="prompt in prompts"
        :key="prompt"
        class="empty-state__prompt"
        @click="emit('prompt', prompt)"
      >
        <span>{{ prompt }}</span>
        <IconArrowUpRight aria-hidden="true" />
      </BaseButton>
    </div>
  </section>
</template>

<script setup lang="ts">
  import BaseButton from '@vue-src/components/common/button/BaseButton.vue'
  import { IconArrowUpRight } from '@vue-src/icons/index.js'
  import { computed } from 'vue'
  import { type AgentLocale, getAgentCopy } from '../agent-copy/index.js'

  const props = defineProps<{ locale: AgentLocale }>()
  const emit = defineEmits<{ prompt: [prompt: string] }>()

  const text = computed(() => getAgentCopy(props.locale))
  // 空态只展示固定四条引导，顺序与产品文案对应。
  const prompts = computed(() => [
    text.value.promptTrend,
    text.value.promptRsi,
    text.value.promptEma,
    text.value.promptBond,
  ])
</script>

<style scoped>
  /* 高度由父级空态行拉伸给定，这里只负责把标题、说明与快捷提问整体居中。 */
  .empty-state {
    display: flex;
    flex-direction: column;
    justify-content: center;
    align-items: center;
    gap: 8px;
    color: var(--klc-color-ui-text);
    text-align: center;
  }

  h2 {
    margin: var(--klc-space-4, 4px) 0 0;
    font-size: var(--klc-text-16-font-size, 16px);
    line-height: var(--klc-text-16-line-height, 24px);
  }
  .empty-state > p {
    margin: 0 0 var(--klc-space-8, 8px);
    color: var(--klc-color-ui-muted);
    font-size: var(--klc-text-12-font-size, 12px);
    line-height: var(--klc-text-12-line-height, 16px);
  }

  .empty-state__prompts {
    width: 100%;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--klc-space-8, 8px);
  }
  .empty-state__prompt {
    --base-button-height: auto;
    --base-button-inline-padding: var(--klc-space-12, 12px);
    --base-button-padding-block: 7px;
    --base-button-gap: var(--klc-space-8, 8px);
    --base-button-radius: var(--klc-radius-full, 9999px);
    --base-button-color: var(--klc-color-ui-text);
    --base-button-background: var(--klc-color-ui-surface);
    --base-button-font-size: var(--klc-text-12-font-size, 12px);
    --base-button-line-height: normal;
    --base-button-underline: none;
    --base-button-border-color: var(--klc-color-ui-border);
    max-width: 100%;
    min-height: 36px;
    text-align: center;
  }
  .empty-state__prompts span {
    min-width: 0;
    overflow-wrap: anywhere;
  }
</style>
