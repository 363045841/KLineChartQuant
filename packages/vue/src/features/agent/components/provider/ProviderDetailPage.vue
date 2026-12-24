<!-- 提供商详情：局部返回头、连接与名称表单、模型区和删除确认。 -->
<template>
  <div class="provider-detail settings-detail-page">
    <header class="settings-detail-header">
      <div class="settings-detail-header__identity">
        <BaseIconButton :label="text.back" @click="emit('back')">
          <IconArrowLeft aria-hidden="true" />
        </BaseIconButton>
        <BaseGlyph :text="provider.name" />
        <h3 class="settings-detail-header__title">{{ provider.name }}</h3>
      </div>
      <div class="provider-detail__actions">
        <BaseChip :tone="isConnected ? 'success' : 'neutral'">
          {{ isConnected ? text.connected : text.needsSetup }}
        </BaseChip>
        <BaseIconButton
          :label="text.deleteProvider"
          tone="danger"
          :disabled="store.providerBusy"
          @click="openDelete"
        >
          <IconTrash aria-hidden="true" />
        </BaseIconButton>
      </div>
    </header>

    <p v-if="store.errors.provider && !deleteOpen" class="provider-detail__error" role="alert">
      {{ store.errors.provider.message }}
    </p>

    <section class="settings-detail-section">
      <h4 class="settings-detail-section__heading">{{ text.connectionSection }}</h4>
      <SettingsCard>
        <div class="settings-detail-form">
          <ProviderConnectionFields
            :draft="draft"
            :protocol-options="protocolOptions"
            :saved-credential="provider.credentialPresent"
            :locale="locale"
            @add-header="addHeader"
            @remove-header="removeHeader"
          />
          <div class="provider-detail__form-footer">
            <p
              v-if="validationError || store.errors.connection"
              class="provider-detail__error"
              role="alert"
            >
              {{ validationError || store.errors.connection?.message }}
            </p>
            <BaseButton :disabled="!dirty || store.savingConnection" @click="discardConnection">
              {{ text.discardChanges }}
            </BaseButton>
            <BaseButton
              variant="primary"
              :disabled="!dirty || store.savingConnection"
              @click="saveConnection"
            >
              {{ store.savingConnection ? text.saving : text.saveChanges }}
            </BaseButton>
          </div>
        </div>
      </SettingsCard>
    </section>

    <section class="settings-detail-section">
      <h4 class="settings-detail-section__heading">{{ text.models }}</h4>
      <ProviderModelSection
        :provider="provider"
        :catalog-state="catalogState"
        :busy-keys="store.modelBusyKeys"
        :models-error="store.errors.models"
        :locale="locale"
        @refresh="refreshModels"
        @toggle="toggleModel"
      />
    </section>

    <BaseModal
      :open="deleteOpen"
      :title="text.deleteProvider"
      width="min(92vw, 420px)"
      body="form"
      @update:open="setDeleteOpen"
    >
      <p class="provider-detail__confirm-text">{{ text.deleteProviderConfirm }}</p>
      <p v-if="store.errors.provider" class="provider-detail__error" role="alert">
        {{ store.errors.provider.message }}
      </p>
      <template #footer-end>
        <BaseButton @click="closeDelete">{{ text.cancel }}</BaseButton>
        <BaseButton
          class="provider-detail__danger"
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
  import BaseGlyph from '@vue-src/components/common/BaseGlyph.vue'
  import BaseButton from '@vue-src/components/common/button/BaseButton.vue'
  import BaseIconButton from '@vue-src/components/common/button/BaseIconButton.vue'
  import BaseModal from '@vue-src/components/common/dialog/BaseModal.vue'
  import type { ProviderView } from '@vue-src/features/agent/agent-contracts.js'
  import { type AgentLocale, getAgentCopy } from '@vue-src/features/agent/agent-copy/index.js'
  import type { AgentProviderSettingsStore } from '@vue-src/features/agent/browser-agent/provider-settings/types.js'
  import '@vue-src/components/settings/impl/settings-detail.css'
  import SettingsCard from '@vue-src/components/settings/impl/SettingsCard.vue'
  import { IconArrowLeft, IconTrash } from '@vue-src/icons/index.js'
  import { computed } from 'vue'
  import { useProviderDetail } from './impl/useProviderDetail.js'
  import ProviderConnectionFields from './ProviderConnectionFields.vue'
  import ProviderModelSection from './ProviderModelSection.vue'

  const props = defineProps<{
    store: AgentProviderSettingsStore
    provider: ProviderView
    locale: AgentLocale
  }>()
  const emit = defineEmits<{ back: [] }>()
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

<style scoped>
  .provider-detail__actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--klc-space-4) var(--klc-space-8);
  }

  .provider-detail__form-footer {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: flex-end;
    gap: var(--klc-space-8);
  }

  .provider-detail__error {
    margin: 0;
    margin-inline-end: auto;
    color: var(--klc-color-ui-danger-text);
    font-size: var(--klc-text-12-font-size);
    overflow-wrap: anywhere;
  }

  .provider-detail__confirm-text {
    margin: 0;
    color: var(--klc-color-ui-muted);
    font-size: var(--klc-text-13-font-size);
    line-height: var(--klc-text-13-line-height);
  }

  .provider-detail__danger {
    --base-button-color: var(--klc-color-ui-danger-text);
    --base-button-hover-color: var(--klc-color-ui-danger);
  }
</style>
