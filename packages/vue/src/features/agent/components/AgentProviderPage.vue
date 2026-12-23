<!-- Agent 供应商页：配置列表、连接表单和模型池按顺序呈现。 -->
<template>
  <div class="provider-page">
    <section>
      <h4>{{ text.providerProfile }}</h4>
      <SettingsCard>
        <AgentRowList>
          <AgentListRow
            v-for="profile in store.profiles"
            :key="profile.id"
            v-model:draft="name"
            :mode="rowMode(profile.id)"
            :active="profile.id === store.snapshot?.activeProfileId"
            :locale="locale"
            :rename-label="text.providerProfileName"
            :invalid="store.profileNameError !== null"
            :confirm-label="text.deleteProviderProfile"
            @select="store.selectProfile(profile.id)"
            @submit="submitName"
            @delete="deleteProfile(profile.id)"
            @cancel="cancelEdit"
          >
            {{ profile.name }}
            <template #actions>
              <BaseIconButton :label="`${text.renameProviderProfile}: ${profile.name}`" @click="editProfile({ mode: 'rename', id: profile.id }, profile.name)">
                <IconPencil aria-hidden="true" />
              </BaseIconButton>
              <BaseIconButton :label="`${text.deleteProviderProfile}: ${profile.name}`" tone="danger" @click="editProfile({ mode: 'delete', id: profile.id })">
                <IconTrash aria-hidden="true" />
              </BaseIconButton>
            </template>
          </AgentListRow>
          <AgentListRow
            v-if="editor?.mode === 'create'"
            v-model:draft="name"
            mode="rename"
            :locale="locale"
            :rename-label="text.providerProfileName"
            :rename-placeholder="text.providerProfileName"
            :confirm-label="text.deleteProviderProfile"
            :invalid="store.profileNameError !== null"
            @submit="submitName"
            @cancel="cancelEdit"
          />
        </AgentRowList>
        <div class="provider-page__actions">
          <BaseButton v-if="editor?.mode !== 'create'" @click="editProfile({ mode: 'create' })">{{ text.newProviderProfile }}</BaseButton>
          <p v-if="store.profileNameError" class="provider-page__error" role="alert">{{ store.profileNameError.message }}</p>
        </div>
      </SettingsCard>
    </section>

    <template v-if="store.draft.profileId">
      <section class="provider-page__form">
        <SettingsRow :label="text.apiProtocol">
          <SettingsSelect :label="text.apiProtocol" :value="store.draft.protocol" :options="protocols" @update="changeProtocol" />
        </SettingsRow>
        <BaseField :label="text.baseUrl" v-slot="{ controlAttrs }">
          <BaseInput v-bind="controlAttrs" :model-value="store.draft.baseUrl" type="url" @update:model-value="changeField('baseUrl', $event)" />
        </BaseField>
        <BaseField :label="text.apiKey" v-slot="{ controlAttrs }">
          <BaseInput v-bind="controlAttrs" :model-value="store.draft.apiKey" type="password" autocomplete="new-password" :placeholder="store.snapshot?.credentialPresent ? '••••••••' : text.apiKeyPlaceholder" @update:model-value="changeField('apiKey', $event)" />
        </BaseField>
        <BaseField :label="text.additionalHeaders" v-slot="{ controlAttrs }">
          <BaseTextarea v-bind="controlAttrs" :model-value="store.draft.headers" :max-rows="8" spellcheck="false" @update:model-value="changeField('headers', $event)" />
        </BaseField>
      </section>

      <section>
        <h4>{{ text.modelPool }}</h4>
        <SettingsCard>
          <div class="provider-page__search">
            <SearchField v-model="search" :placeholder="text.modelSearchPlaceholder" :aria-label="text.modelSearchPlaceholder" />
            <BaseIconButton :label="text.refreshModels" :disabled="store.catalogLoading || !store.snapshot?.credentialPresent" @click="store.refreshCatalog()">
              <IconRefresh :class="{ 'klc-spin': store.catalogLoading }" aria-hidden="true" />
            </BaseIconButton>
          </div>
          <ul v-if="models.length" class="provider-page__models">
            <li v-for="{ model, offline } in models" :key="model.id">
              <span class="provider-page__name" :title="model.name">{{ model.name }}</span>
              <small v-if="model.contextWindow" :title="text.contextWindow">{{ model.contextWindow.toLocaleString(locale) }}</small>
              <small v-if="offline">{{ text.modelOffline }}</small>
              <ToggleSwitch :model-value="store.poolIds.has(model.id)" :label="model.name" size="compact" @update:model-value="setModel(model.id, $event)" />
            </li>
          </ul>
        </SettingsCard>
      </section>
    </template>
  </div>
</template>

<script setup lang="ts">
  import BaseButton from '@vue-src/components/common/button/BaseButton.vue'
  import BaseIconButton from '@vue-src/components/common/button/BaseIconButton.vue'
  import BaseField from '@vue-src/components/common/form/BaseField.vue'
  import BaseInput from '@vue-src/components/common/form/BaseInput.vue'
  import BaseTextarea from '@vue-src/components/common/form/BaseTextarea.vue'
  import SearchField from '@vue-src/components/common/form/SearchField.vue'
  import ToggleSwitch from '@vue-src/components/common/form/ToggleSwitch.vue'
  import SettingsCard from '@vue-src/components/settings/impl/SettingsCard.vue'
  import SettingsRow from '@vue-src/components/settings/impl/SettingsRow.vue'
  import SettingsSelect from '@vue-src/components/settings/impl/SettingsSelect.vue'
  import { IconPencil, IconRefresh, IconTrash } from '@vue-src/icons/index.js'
  import { computed } from 'vue'
  import { type AgentLocale, getAgentCopy } from '../agent-copy/index.js'
  import type { AgentProviderSettingsStore } from '../browser-agent/provider-settings/types.js'
  import AgentListRow from './AgentListRow.vue'
  import AgentRowList from './AgentRowList.vue'
  import { useAgentProviderPage } from './useAgentProviderPage.js'

  const props = defineProps<{ store: AgentProviderSettingsStore; locale: AgentLocale }>()
  const text = computed(() => getAgentCopy(props.locale))
  const { editor, name, search, protocols, models, rowMode, editProfile, cancelEdit, submitName, deleteProfile, changeField, changeProtocol, setModel } =
    useAgentProviderPage(props.store, () => text.value)
</script>

<style scoped>
  .provider-page { display: grid; gap: var(--klc-space-20, 20px); }
  h4 { margin: 0 0 var(--klc-space-8); font-size: var(--klc-text-13-font-size); }
  .provider-page__form {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 220px), 1fr));
    align-items: start;
    gap: var(--klc-space-12);
    padding: var(--klc-space-12);
    border: 1px solid var(--klc-color-ui-border);
    border-radius: var(--klc-radius-md);
  }
  .provider-page__form > :first-child { --settings-row-inset: 0px; grid-column: 1 / -1; }
  .provider-page__form > :last-child { grid-column: 1 / -1; }
  .provider-page__actions, .provider-page__search { padding: var(--klc-space-8) var(--klc-space-12); }
  .provider-page__search { display: flex; gap: var(--klc-space-8); align-items: center; }
  .provider-page__search > :first-child { flex: 1; }
  .provider-page__models { list-style: none; margin: 0; padding: 0; }
  .provider-page__models li {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: var(--klc-space-8);
    padding: var(--klc-space-8) var(--klc-space-12);
  }
  .provider-page__models li + li { border-top: 1px solid var(--klc-color-ui-border); }
  .provider-page__name { flex: 1 1 100px; min-width: 0; overflow-wrap: anywhere; }
  .provider-page__models small { color: var(--klc-color-ui-muted); }
  .provider-page__error { color: var(--klc-color-ui-danger-text); overflow-wrap: anywhere; }
</style>
