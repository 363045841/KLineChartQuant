<!-- 单个模型行：名称、紧凑元信息胶囊、能力图标与启用/停用按钮。 -->
<template>
  <li class="provider-model">
    <span class="provider-model__name" :title="model.name">{{ model.name }}</span>
    <span class="provider-model__details">
      <span
        v-if="tokenSummary"
        class="provider-model__tokens provider-inset-surface"
        :title="tokenSummary"
      >
        {{ tokenSummary }}
      </span>
      <span
        v-if="reasoningLabel"
        class="provider-model__capability provider-inset-surface"
        role="img"
        :title="reasoningLabel"
        :aria-label="reasoningLabel"
      >
        <IconBrain aria-hidden="true" />
      </span>
      <span v-if="offline" class="provider-model__offline">{{ text.modelOffline }}</span>
      <span
        class="provider-model__capability provider-inset-surface provider-model__visibility"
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
      </span>
    </span>
  </li>
</template>

<script setup lang="ts">
  import './provider-surface.css'

  import type { ProviderModelView } from '@vue-src/features/agent/agent-contracts.js'
  import { type AgentLocale, getAgentCopy } from '@vue-src/features/agent/agent-copy/index.js'
  import BaseIconButton from '@vue-src/components/common/button/BaseIconButton.vue'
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
  .provider-model {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--klc-space-8) var(--klc-space-12);
    padding-block: var(--klc-space-8);
  }

  .provider-model__name {
    flex: 1 1 160px;
    min-inline-size: 0;
    overflow: hidden;
    font-size: var(--klc-text-13-font-size);
    font-weight: var(--klc-font-weight-ui);
    line-height: var(--klc-text-13-line-height);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .provider-model__details {
    display: flex;
    flex: 0 1 auto;
    flex-wrap: wrap;
    align-items: center;
    justify-content: flex-end;
    gap: var(--klc-space-4);
    min-inline-size: 0;
  }

  .provider-model__tokens,
  .provider-model__capability {
    display: inline-flex;
    flex: 0 0 auto;
    align-items: center;
    color: var(--klc-color-ui-muted);
    font-size: var(--klc-text-11-font-size);
    line-height: var(--klc-text-11-line-height);
    white-space: nowrap;
  }

  .provider-model__tokens {
    padding: 2px var(--klc-space-8);
    border-radius: var(--klc-radius-xs);
  }

  .provider-model__capability {
    justify-content: center;
    width: 22px;
    height: 22px;
    border-radius: var(--klc-radius-xs);
  }

  .provider-model__capability svg {
    width: 13px;
    height: 13px;
  }

  .provider-model__offline {
    flex: 0 0 auto;
    color: var(--klc-color-ui-danger-text);
    font-size: var(--klc-text-11-font-size);
    line-height: var(--klc-text-11-line-height);
  }

  .provider-model__visibility {
    padding: 0;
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
