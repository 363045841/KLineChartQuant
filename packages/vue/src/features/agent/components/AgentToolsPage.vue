<!-- Agent 工具列表：只展示工具说明与启用开关，不提供参数与运行调试入口。 -->
<template>
  <div class="settings-list">
    <p v-if="store.tools.length === 0" class="settings-empty" role="status">
      {{ text.noTools }}
    </p>
    <ul v-else class="settings-list__items">
      <li v-for="tool in store.tools" :key="tool.name" class="settings-list__row">
        <BaseCheckbox
          class="settings-list__check"
          :model-value="tool.enabled"
          :aria-label="tool.label"
          @update:model-value="store.setToolEnabled(tool.name, $event)"
        >
          <span class="settings-list__identity">
            <span class="settings-list__title">{{ tool.label }}</span>
            <span v-if="tool.description" class="settings-list__description">{{ tool.description }}</span>
          </span>
        </BaseCheckbox>
      </li>
    </ul>
  </div>
</template>

<script setup lang="ts">
  import '@vue-src/components/settings/impl/settings-list.css'

  import BaseCheckbox from '@vue-src/components/common/form/BaseCheckbox.vue'
  import { computed } from 'vue'
  import { type AgentLocale, getAgentCopy } from '../agent-copy/index.js'
  import type { AgentToolSettingsStore } from '../browser-agent/tool-settings/types.js'

  const props = defineProps<{ store: AgentToolSettingsStore; locale: AgentLocale }>()
  const text = computed(() => getAgentCopy(props.locale))
</script>
