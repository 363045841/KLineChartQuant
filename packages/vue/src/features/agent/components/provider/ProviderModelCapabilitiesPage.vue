<!-- 模型能力页：为单个模型声明输入能力，文本固定支持，图片由用户显式选择。 -->
<template>
  <div class="provider-model-capabilities settings-page">
    <SettingsDetailHeader
      :title="model.name"
      :glyph-text="model.name"
      :back-label="text.back"
      @back="emit('back')"
    />
    <section class="settings-group">
      <h4 class="settings-group-title">{{ text.modelCapabilitiesSection }}</h4>
      <SettingsRow :label="text.inputModalities">
        <div class="provider-model-capabilities__options">
          <BaseCheckbox :model-value="true" disabled>{{ text.textInput }}</BaseCheckbox>
          <BaseCheckbox
            v-model="supportsImage"
            :disabled="saving || declaredByCatalog"
          >
            {{ text.imageInput }}
          </BaseCheckbox>
        </div>
        <p v-if="declaredByCatalog" class="settings-hint">
          {{ text.modelCapabilitiesFromCatalog }}
        </p>
      </SettingsRow>
      <p v-if="store.errors.models" class="settings-form-error" role="alert">
        {{ store.errors.models.message }}
      </p>
      <ModalActions :inset="false">
        <template #end>
          <BaseButton variant="link" size="sm" :disabled="!dirty || saving" @click="save">
            {{ saving ? text.saving : text.saveChanges }}
          </BaseButton>
        </template>
      </ModalActions>
    </section>
  </div>
</template>

<script setup lang="ts">
  import '@vue-src/components/settings/impl/settings-page.css'

  import BaseButton from '@vue-src/components/common/button/BaseButton.vue'
  import ModalActions from '@vue-src/components/common/dialog/ModalActions.vue'
  import BaseCheckbox from '@vue-src/components/common/form/BaseCheckbox.vue'
  import SettingsDetailHeader from '@vue-src/components/settings/impl/SettingsDetailHeader.vue'
  import SettingsRow from '@vue-src/components/settings/impl/SettingsRow.vue'
  import type { ProviderModelView, ProviderView } from '@vue-src/features/agent/agent-contracts.js'
  import { type AgentLocale, getAgentCopy } from '@vue-src/features/agent/agent-copy/index.js'
  import type { AgentProviderSettingsStore } from '@vue-src/features/agent/browser-agent/provider-settings/types.js'
  import { computed } from 'vue'
  import { useProviderModelCapabilities } from './impl/useProviderModelCapabilities.js'

  const props = defineProps<{
    store: AgentProviderSettingsStore
    provider: ProviderView
    model: ProviderModelView
    locale: AgentLocale
  }>()
  const emit = defineEmits<{ back: [] }>()
  const text = computed(() => getAgentCopy(props.locale))
  const { supportsImage, declaredByCatalog, dirty, saving, save } = useProviderModelCapabilities(
    props.store,
    () => props.provider,
    () => props.model,
    () => emit('back'),
  )
</script>

<style scoped>
  .provider-model-capabilities__options {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--klc-space-12);
  }
</style>
