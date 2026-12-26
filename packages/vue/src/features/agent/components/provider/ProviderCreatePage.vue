<!-- 新建提供商：名称与连接一起校验并原子提交。 -->
<template>
  <div class="settings-page">
    <header class="settings-detail-header">
      <div class="settings-detail-header__identity">
        <BaseIconButton :label="text.back" @click="emit('back')">
          <IconArrowLeft aria-hidden="true" />
        </BaseIconButton>
        <h3 class="settings-detail-header__title">{{ text.newProvider }}</h3>
      </div>
    </header>

    <section class="settings-group">
      <h4 class="settings-group-title">{{ text.connectionSection }}</h4>
      <ProviderConnectionFields
        :draft="draft"
        :protocol-options="protocolOptions"
        :saved-credential="false"
        :locale="locale"
        @add-header="addHeader"
        @remove-header="removeHeader"
      />
      <p v-if="errorMessage" class="settings-form-error" role="alert">{{ errorMessage }}</p>
    </section>

    <footer>
      <ModalActions :inset="false">
        <template #end>
          <BaseButton @click="emit('back')">{{ text.cancel }}</BaseButton>
          <BaseButton variant="primary" :disabled="store.providerBusy" @click="create">
            {{ store.providerBusy ? text.saving : text.save }}
          </BaseButton>
        </template>
      </ModalActions>
    </footer>
  </div>
</template>

<script setup lang="ts">
  import BaseButton from '@vue-src/components/common/button/BaseButton.vue'
  import BaseIconButton from '@vue-src/components/common/button/BaseIconButton.vue'
  import ModalActions from '@vue-src/components/common/dialog/ModalActions.vue'
  import { type AgentLocale, getAgentCopy } from '@vue-src/features/agent/agent-copy/index.js'
  import type { AgentProviderSettingsStore } from '@vue-src/features/agent/browser-agent/provider-settings/types.js'
  import '@vue-src/components/settings/impl/settings-detail.css'
  import '@vue-src/components/settings/impl/settings-page.css'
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
  const errorMessage = computed(() => validationError.value || providerError.value?.message || '')

  /** 创建成功时进入新提供商详情。 */
  async function create(): Promise<void> {
    const providerId = await submit()
    if (providerId) emit('created', providerId)
  }
</script>
