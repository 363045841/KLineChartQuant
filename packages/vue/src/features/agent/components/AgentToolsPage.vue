<!-- Agent 工具设置，开关与调试参数按需展开。 -->
<template>
  <div class="agent-tools-page">
    <article v-for="tool in store.tools" :key="tool.name" class="agent-tools-page__tool">
      <header>
        <h4>{{ tool.label }}</h4>
        <ToggleSwitch :model-value="tool.enabled" :label="tool.label" size="compact" @update:model-value="store.setToolEnabled(tool.name, $event)" />
      </header>
      <details class="agent-tools-page__parameters">
        <summary>
          <span>{{ text.toolParameters }}</span>
          <IconChevronDown class="agent-tools-page__chevron" aria-hidden="true" />
        </summary>
        <BaseTextarea :model-value="store.toolInputs[tool.name]" size="sm" :max-rows="12" spellcheck="false" :aria-label="`${tool.label} ${text.toolParameters}`" @update:model-value="store.setToolInput(tool.name, $event)" />
      </details>
      <div>
        <BaseButton :disabled="!tool.enabled || store.runningToolName !== null" @click="store.debugTool(tool.name)">
          {{ store.runningToolName === tool.name ? text.toolRunning : text.toolRun }}
        </BaseButton>
      </div>
      <p v-if="store.toolErrors[tool.name]" class="agent-tools-page__error" role="alert">{{ store.toolErrors[tool.name] }}</p>
      <pre v-if="store.toolResults[tool.name]">{{ store.toolResults[tool.name]?.content }}</pre>
    </article>
    <p v-if="!store.tools.length" role="status">{{ text.noTools }}</p>
  </div>
</template>

<script setup lang="ts">
  import BaseButton from '@vue-src/components/common/button/BaseButton.vue'
  import BaseTextarea from '@vue-src/components/common/form/BaseTextarea.vue'
  import ToggleSwitch from '@vue-src/components/common/form/ToggleSwitch.vue'
  import { IconChevronDown } from '@vue-src/icons/index.js'
  import { computed } from 'vue'
  import { type AgentLocale, getAgentCopy } from '../agent-copy/index.js'
  import type { AgentProviderSettingsStore } from '../browser-agent/provider-settings/types.js'

  const props = defineProps<{ store: AgentProviderSettingsStore; locale: AgentLocale }>()
  const text = computed(() => getAgentCopy(props.locale))
</script>

<style scoped>
  .agent-tools-page, .agent-tools-page__tool { display: grid; gap: var(--klc-space-12); }
  .agent-tools-page__tool {
    padding: var(--klc-space-12);
    border: 1px solid var(--klc-color-ui-border);
    border-radius: var(--klc-radius-md);
  }
  header { display: flex; align-items: center; justify-content: space-between; gap: var(--klc-space-8); }
  h4, pre, p { margin: 0; }
  .agent-tools-page__parameters summary {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--klc-space-8);
    list-style: none;
    cursor: pointer;
  }
  .agent-tools-page__parameters summary::-webkit-details-marker { display: none; }
  .agent-tools-page__parameters summary:focus-visible { outline: 2px solid var(--klc-color-ui-focus); outline-offset: 2px; }
  .agent-tools-page__parameters[open] summary { margin-block-end: var(--klc-space-8); }
  .agent-tools-page__chevron {
    flex: none;
    width: 14px;
    height: 14px;
    color: var(--klc-color-ui-muted);
    transition: transform var(--klc-motion-dur-fast) var(--klc-motion-ease-standard);
  }
  .agent-tools-page__parameters[open] .agent-tools-page__chevron { transform: rotate(180deg); }
  pre {
    max-height: 200px;
    padding: var(--klc-space-8);
    overflow: auto;
    background: var(--klc-color-ui-input);
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
  .agent-tools-page__error { color: var(--klc-color-ui-danger-text); overflow-wrap: anywhere; }
</style>
