<!-- 时间线空态：引导文案与快捷提问按钮。 -->
<template>
  <section class="empty-state">
    <h2>{{ text.emptyTitle }}</h2>
    <p>{{ text.emptyBody }}</p>
    <div class="empty-state__prompts">
      <button
        v-for="prompt in prompts"
        :key="prompt"
        type="button"
        @click="emit('prompt', prompt)"
      >
        <span>{{ prompt }}</span>
        <IconArrowUpRight aria-hidden="true" />
      </button>
    </div>
  </section>
</template>

<script setup lang="ts">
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
  /* 高度由父级空态行拉伸给定，这里只负责把标题、说明与快捷指令列表整体居中。 */
  .empty-state {
    display: flex;
    flex-direction: column;
    justify-content: center;
    align-items: center;
    gap: calc(var(--klc-space-4, 4px) + var(--klc-space-2, 2px));
    color: var(--klc-color-ui-text);
    text-align: center;
  }

  h2 {
    margin: var(--klc-space-4, 4px) 0 0;
    font-size: var(--klc-text-16-font-size, 16px);
    line-height: var(--klc-text-16-line-height, 24px);
    letter-spacing: -0.01em;
  }

  .empty-state > p {
    margin: 0 0 var(--klc-space-12, 12px);
    color: var(--klc-color-ui-text-soft);
    font-size: var(--klc-text-12-font-size, 12px);
    line-height: var(--klc-text-12-line-height, 16px);
  }

  .empty-state__prompts {
    width: min(100%, 296px);
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: var(--klc-space-4, 4px);
  }

  .empty-state__prompts button {
    width: 100%;
    min-height: 32px;
    box-sizing: border-box;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--klc-space-8, 8px);
    padding: var(--klc-space-4, 4px) calc(var(--klc-space-8, 8px) + var(--klc-space-2, 2px));
    border: 0;
    border-radius: var(--klc-radius-sm, 6px);
    background: color-mix(in srgb, var(--klc-color-ui-text) 3.5%, transparent);
    box-shadow: none;
    color: var(--klc-color-ui-muted);
    font: inherit;
    font-size: var(--klc-text-12-font-size, 12px);
    text-align: left;
    cursor: pointer;
    transition:
      background-color var(--klc-motion-dur-fast) var(--klc-motion-ease-standard),
      color var(--klc-motion-dur-fast) var(--klc-motion-ease-standard);
  }

  .empty-state__prompts button :deep(svg) {
    flex: 0 0 auto;
    width: 14px;
    height: 14px;
    color: var(--klc-color-ui-text-soft);
    transition:
      color var(--klc-motion-dur-fast) var(--klc-motion-ease-standard),
      transform var(--klc-motion-dur-fast) var(--klc-motion-ease-out);
  }

  .empty-state__prompts button:hover,
  .empty-state__prompts button:focus-visible {
    background: var(--klc-color-ui-hover);
    color: var(--klc-color-ui-text);
    outline: none;
  }

  .empty-state__prompts button:focus-visible {
    box-shadow: inset 0 0 0 1px var(--klc-color-ui-border-strong);
  }

  .empty-state__prompts button:hover :deep(svg),
  .empty-state__prompts button:focus-visible :deep(svg) {
    color: var(--klc-color-ui-text);
    transform: translate(1px, -1px);
  }

  .empty-state__prompts span {
    min-width: 0;
    overflow-wrap: anywhere;
  }
</style>
