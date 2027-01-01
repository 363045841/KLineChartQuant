<!-- 单个模型行：名称、紧凑元信息胶囊、能力设置与停用/启用按钮。 -->
<template>
  <li class="settings-list__row">
    <span class="settings-list__identity" :title="model.name">
      <span class="settings-list__title">{{ model.name }}</span>
    </span>
    <span class="settings-list__details">
      <BaseChip v-if="tokenSummary" :title="tokenSummary">
        {{ tokenSummary }}
      </BaseChip>
      <BaseChip
        v-if="reasoningLabel"
        icon-only
        role="img"
        :title="reasoningLabel"
        :aria-label="reasoningLabel"
      >
        <IconBrain aria-hidden="true" />
      </BaseChip>
      <BaseChip icon-only>
        <BaseButton
          class="provider-model__icon-button"
          variant="ghost"
          size="icon-xs"
          :aria-label="text.modelCapabilities"
          :title="text.modelCapabilities"
          @click="emit('configure')"
        >
          <IconSettings aria-hidden="true" />
        </BaseButton>
      </BaseChip>
      <BaseChip
        icon-only
        class="provider-model__visibility"
        :class="{ 'is-hidden': !enabled }"
      >
        <BaseButton
          class="provider-model__icon-button"
          variant="ghost"
          size="icon-xs"
          :aria-label="enabled ? text.disableModel : text.enableModel"
          :title="enabled ? text.disableModel : text.enableModel"
          @click="emit('toggle', !enabled)"
        >
          <IconEyeOff v-if="!enabled" aria-hidden="true" />
          <IconEye v-else aria-hidden="true" />
        </BaseButton>
      </BaseChip>
    </span>
  </li>
</template>

<script setup lang="ts">
  import '@vue-src/components/settings/impl/settings-list.css'

  import BaseChip from '@vue-src/components/common/BaseChip.vue'
  import BaseButton from '@vue-src/components/common/button/BaseButton.vue'
  import type { ProviderModelView } from '@vue-src/features/agent/agent-contracts.js'
  import { type AgentLocale, getAgentCopy } from '@vue-src/features/agent/agent-copy/index.js'
  import { IconBrain, IconEye, IconEyeOff, IconSettings } from '@vue-src/icons/index.js'
  import { computed } from 'vue'
  import { formatModelReasoningLabel, formatModelTokenSummary } from './impl/formatProviderModel.js'

  const props = defineProps<{
    model: ProviderModelView
    enabled: boolean
    locale: AgentLocale
  }>()
  const emit = defineEmits<{ toggle: [enabled: boolean]; configure: [] }>()
  const text = computed(() => getAgentCopy(props.locale))
  const tokenSummary = computed(() =>
    formatModelTokenSummary(props.model, text.value, props.locale),
  )
  const reasoningLabel = computed(() => formatModelReasoningLabel(props.model, text.value))
</script>

<style scoped>
  .provider-model__visibility.is-hidden {
    opacity: 0.55;
  }

  .settings-list__details .provider-model__icon-button {
    width: var(--klc-space-16);
    height: var(--klc-space-16);
    border-radius: var(--klc-radius-xs);
  }
</style>
