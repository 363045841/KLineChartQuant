<!-- 会话设置页：会话标题总结模型从跟随运行模型与跨 Provider 模型池中选择。 -->
<template>
  <div class="settings-page">
    <section class="settings-group">
      <h4 class="settings-group-title">{{ text.sessionTitleSection }}</h4>
      <SettingsRow :label="text.titleModel" :item-id="AGENT_SESSION_ITEM_IDS.titleModel">
        <DropMenu
          :label="text.titleModel"
          :groups="groups"
          trigger-variant="select"
          :trigger-value="selectedLabel"
          fill
          :tooltip="false"
          :empty-text="text.noModelsInPool"
          @select="selectTitleModel"
        />
      </SettingsRow>
      <p v-if="store.errors.titleModel" class="settings-form-error" role="alert">
        {{ store.errors.titleModel.message }}
      </p>
    </section>
  </div>
</template>

<script setup lang="ts">
  import DropMenu from '@vue-src/components/common/menu/DropMenu.vue'
  import SettingsRow from '@vue-src/components/settings/impl/SettingsRow.vue'
  import { AGENT_SESSION_ITEM_IDS } from '@vue-src/components/settings/impl/settingsCatalog.js'
  import type { AgentLocale } from '@vue-src/features/agent/agent-copy/index.js'
  import type { AgentProviderSettingsStore } from '@vue-src/features/agent/browser-agent/provider-settings/types.js'
  import { useSessionSettings } from './impl/useSessionSettings.js'

  const props = defineProps<{
    store: AgentProviderSettingsStore
    locale: AgentLocale
  }>()
  const { text, groups, selectedLabel, selectTitleModel } = useSessionSettings(
    props.store,
    () => props.locale,
  )
</script>
