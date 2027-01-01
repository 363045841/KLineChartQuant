<!-- 提供商详情：局部返回头、连接与名称表单、模型区和删除确认。 -->
<template>
  <div class="provider-detail settings-page">
    <SettingsDetailHeader
      :title="provider.name"
      :glyph-text="provider.name"
      :back-label="text.back"
      @back="emit('back')"
    >
      <template #actions>
        <BaseChip :tone="isConnected ? 'success' : 'neutral'">
          {{ isConnected ? text.connected : text.needsSetup }}
        </BaseChip>
        <BaseChipButton :disabled="store.providerBusy" @click="disableProvider">
          {{ text.disableProvider }}
        </BaseChipButton>
        <BaseButton
          variant="destructive"
          size="icon-xs"
          :aria-label="text.deleteProvider"
          :disabled="store.providerBusy"
          @click="openDelete"
        >
          <IconTrash aria-hidden="true" />
        </BaseButton>
      </template>
    </SettingsDetailHeader>

    <p v-if="store.errors.provider && !deleteOpen" class="settings-form-error" role="alert">
      {{ store.errors.provider.message }}
    </p>

    <section class="settings-group">
      <h4 class="settings-group-title">{{ text.connectionSection }}</h4>
      <ProviderConnectionFields
        :draft="draft"
        :protocol-options="protocolOptions"
        :saved-credential="provider.credentialPresent"
        :locale="locale"
        @add-header="addHeader"
        @remove-header="removeHeader"
      />
      <ModalActions :inset="false">
        <template v-if="validationError || store.errors.connection" #start>
          <p class="settings-form-error" role="alert">
            {{ validationError || store.errors.connection?.message }}
          </p>
        </template>
        <template #end>
          <BaseButton variant="link" size="sm" :disabled="!dirty || store.savingConnection" @click="discardConnection">
            {{ text.discardChanges }}
          </BaseButton>
          <BaseButton
            variant="link"
            size="sm"
            :disabled="!dirty || store.savingConnection"
            @click="saveConnection"
          >
            {{ store.savingConnection ? text.saving : text.saveChanges }}
          </BaseButton>
        </template>
      </ModalActions>
    </section>

    <section class="settings-group">
      <h4 class="settings-group-title">{{ text.models }}</h4>
      <ProviderModelSection
        :provider="provider"
        :catalog-state="catalogState"
        :models-error="store.errors.models"
        :locale="locale"
        @refresh="refreshModels"
        @toggle="toggleModel"
        @configure="model => emit('model-capabilities', model)"
      />
    </section>

    <BaseModal
      :open="deleteOpen"
      :title="text.deleteProvider"
      width="min(92vw, 420px)"
      body="form"
      @update:open="setDeleteOpen"
    >
      <p class="settings-confirm-text">{{ text.deleteProviderConfirm }}</p>
      <p v-if="store.errors.provider" class="settings-form-error" role="alert">
        {{ store.errors.provider.message }}
      </p>
      <template #footer-end>
        <BaseButton variant="link" size="sm" @click="closeDelete">{{ text.cancel }}</BaseButton>
        <BaseButton
          variant="link-danger"
          size="sm"
          :disabled="store.providerBusy"
          @click="confirmDelete"
        >
          {{ store.providerBusy ? text.saving : text.deleteProvider }}
        </BaseButton>
      </template>
    </BaseModal>
  </div>
</template>

<script setup lang="ts">
  import BaseChip from '@vue-src/components/common/BaseChip.vue'
  import BaseChipButton from '@vue-src/components/common/button/BaseChipButton.vue'
  import BaseButton from '@vue-src/components/common/button/BaseButton.vue'
  import BaseModal from '@vue-src/components/common/dialog/BaseModal.vue'
  import ModalActions from '@vue-src/components/common/dialog/ModalActions.vue'
  import SettingsDetailHeader from '@vue-src/components/settings/impl/SettingsDetailHeader.vue'
  import type { ProviderModelView, ProviderView } from '@vue-src/features/agent/agent-contracts.js'
  import { type AgentLocale, getAgentCopy } from '@vue-src/features/agent/agent-copy/index.js'
  import type { AgentProviderSettingsStore } from '@vue-src/features/agent/browser-agent/provider-settings/types.js'
  import '@vue-src/components/settings/impl/settings-page.css'
  import { IconTrash } from '@vue-src/icons/index.js'
  import { computed } from 'vue'
  import { useProviderDetail } from './impl/useProviderDetail.js'
  import ProviderConnectionFields from './ProviderConnectionFields.vue'
  import ProviderModelSection from './ProviderModelSection.vue'

  const props = defineProps<{
    store: AgentProviderSettingsStore
    provider: ProviderView
    locale: AgentLocale
  }>()
  const emit = defineEmits<{ back: []; 'model-capabilities': [model: ProviderModelView] }>()
  const text = computed(() => getAgentCopy(props.locale))
  const {
    draft,
    dirty,
    protocolOptions,
    addHeader,
    removeHeader,
    validationError,
    deleteOpen,
    isConnected,
    catalogState,
    saveConnection,
    discardConnection,
    refreshModels,
    toggleModel,
    disableProvider,
    openDelete,
    closeDelete,
    confirmDelete,
    setDeleteOpen,
  } = useProviderDetail(
    props.store,
    () => props.provider,
    () => text.value,
    () => emit('back'),
  )
</script>
