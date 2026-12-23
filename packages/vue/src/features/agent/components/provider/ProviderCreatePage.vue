<!-- 新建提供商：名称与连接一起校验并原子提交。 -->
<template>
  <div class="provider-create">
    <header class="provider-create__header">
      <BaseIconButton :label="text.back" @click="emit('back')">
        <IconArrowLeft aria-hidden="true" />
      </BaseIconButton>
      <h3>{{ text.newProvider }}</h3>
    </header>

    <SettingsCard>
      <div class="provider-create__form">
        <ProviderConnectionFields
          :draft="draft"
          :protocol-options="protocolOptions"
          :saved-credential="false"
          :locale="locale"
          @add-header="addHeader"
          @remove-header="removeHeader"
        />
        <p v-if="errorMessage" class="provider-create__error" role="alert">{{ errorMessage }}</p>
      </div>
    </SettingsCard>

    <footer class="provider-create__actions">
      <BaseButton @click="emit('back')">{{ text.cancel }}</BaseButton>
      <BaseButton variant="primary" :disabled="store.providerBusy" @click="create">
        {{ store.providerBusy ? text.saving : text.save }}
      </BaseButton>
    </footer>
  </div>
</template>

<script setup lang="ts">
  import type { AgentProviderSettingsStore } from '@vue-src/features/agent/browser-agent/provider-settings/types.js'
  import { type AgentLocale, getAgentCopy } from '@vue-src/features/agent/agent-copy/index.js'
  import BaseButton from '@vue-src/components/common/button/BaseButton.vue'
  import BaseIconButton from '@vue-src/components/common/button/BaseIconButton.vue'
  import SettingsCard from '@vue-src/components/settings/impl/SettingsCard.vue'
  import { IconArrowLeft } from '@vue-src/icons/index.js'
  import { computed } from 'vue'
  import { useProviderCreate } from './impl/useProviderCreate.js'
  import ProviderConnectionFields from './ProviderConnectionFields.vue'

  const props = defineProps<{ store: AgentProviderSettingsStore; locale: AgentLocale }>()
  const emit = defineEmits<{ back: []; created: [providerId: string] }>()
  const text = computed(() => getAgentCopy(props.locale))
  const {
    draft,
    protocolOptions,
    validationError,
    providerError,
    addHeader,
    removeHeader,
    submit,
  } = useProviderCreate(props.store, () => text.value)
  const errorMessage = computed(
    () => validationError.value || providerError.value?.message || '',
  )

  /** 创建成功时进入新提供商详情。 */
  async function create(): Promise<void> {
    const providerId = await submit()
    if (providerId) emit('created', providerId)
  }
</script>

<style scoped>
  .provider-create {
    display: grid;
    gap: var(--klc-space-16);
    min-inline-size: 0;
  }

  .provider-create__header {
    display: flex;
    align-items: center;
    gap: var(--klc-space-8);
  }

  .provider-create__header h3 {
    margin: 0;
    font-size: var(--klc-text-16-font-size);
    line-height: var(--klc-text-16-line-height);
  }

  .provider-create__form {
    display: grid;
    gap: var(--klc-space-12);
    padding: var(--klc-space-12);
  }

  .provider-create__error {
    margin: 0;
    color: var(--klc-color-ui-danger-text);
    font-size: var(--klc-text-12-font-size);
    overflow-wrap: anywhere;
  }

  .provider-create__actions {
    display: flex;
    justify-content: flex-end;
    gap: var(--klc-space-8);
  }
</style>
