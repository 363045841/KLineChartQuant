<!-- 单个模型行：名称、紧凑元信息胶囊、能力图标与启用/停用按钮。 -->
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
      <span v-if="offline" class="provider-model__offline">{{ text.modelOffline }}</span>
      <BaseChip
        icon-only
        class="provider-model__visibility"
        :class="{ 'is-hidden': !enabled }"
      >
        <BaseIconButton
          class="provider-model__visibility-button"
          :label="enabled ? text.disableModel : text.enableModel"
          :title="enabled ? text.disableModel : text.enableModel"
          :disabled="busy"
          @click="emit('toggle', !enabled)"
        >
          <IconEyeOff v-if="!enabled" aria-hidden="true" />
          <IconEye v-else aria-hidden="true" />
        </BaseIconButton>
      </BaseChip>
    </span>
  </li>
</template>

<script setup lang="ts">
  import '@vue-src/components/settings/impl/settings-list.css'

  import BaseChip from '@vue-src/components/common/BaseChip.vue'
  import BaseIconButton from '@vue-src/components/common/button/BaseIconButton.vue'
  import type { ProviderModelView } from '@vue-src/features/agent/agent-contracts.js'
  import { type AgentLocale, getAgentCopy } from '@vue-src/features/agent/agent-copy/index.js'
  import { IconBrain, IconEye, IconEyeOff } from '@vue-src/icons/index.js'
  import { computed } from 'vue'
  import { formatModelReasoningLabel, formatModelTokenSummary } from './impl/formatProviderModel.js'

  const props = defineProps<{
    model: ProviderModelView
    enabled: boolean
    offline: boolean
    busy: boolean
    locale: AgentLocale
  }>()
  const emit = defineEmits<{ toggle: [enabled: boolean] }>()
  const text = computed(() => getAgentCopy(props.locale))
  const tokenSummary = computed(() =>
    formatModelTokenSummary(props.model, text.value, props.locale),
  )
  const reasoningLabel = computed(() => formatModelReasoningLabel(props.model, text.value))
</script>

<style scoped>
  .provider-model__offline {
    flex: 0 0 auto;
    color: var(--klc-color-ui-danger-text);
    font-size: var(--klc-text-11-font-size);
    line-height: var(--klc-text-11-line-height);
  }

  .provider-model__visibility.is-hidden {
    opacity: 0.55;
  }

  .provider-model__visibility-button {
    --base-icon-button-size: 100%;
    --base-icon-button-icon-size: 64%;
    --base-icon-button-hover-bg: transparent;
    --base-icon-button-focus-bg: transparent;
  }
</style>
