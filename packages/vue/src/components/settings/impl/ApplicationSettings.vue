<!-- 图表与工作台的设置宿主，统一组合行情、Agent、外观和图表子页。 -->
<template>
  <SettingsDialog :page="page" :groups="groups" title="设置" @update:page="emit('navigate', $event)">
    <template #default="{ page: active }">
      <MarketConnectionsSettings v-if="active === 'connections'">
        <template v-if="$slots['source-management']" #source-management><slot name="source-management" /></template>
      </MarketConnectionsSettings>
      <AgentSettingsPage v-else-if="agent && agentPage" :page="agentPage.id" :settings="agent" />
      <ShortcutSettings v-else-if="active === 'shortcuts'" />
      <div v-else class="settings-page">
        <ChartThemeSettings
          v-if="active === 'theme'"
          :settings="settings"
          :theme="theme"
          @colors="applyColors"
        />
        <section v-for="group in fieldGroups" :key="group.id" class="settings-group">
          <h4 class="settings-group-title">{{ group.label }}</h4>
          <SettingsFieldRow
            v-for="field in group.fields"
            :key="field.path"
            :field="field"
            :value="readSetting(settings, field.path)"
            @update="updateField(field.path, $event)"
          />
        </section>
        <section v-if="active === 'cache' && cache" class="settings-group">
          <h4 class="settings-group-title">用量</h4>
          <SettingsRow label="当前用量">
            <span class="settings-cache-usage">{{ cacheUsage }}</span>
            <BaseButton :disabled="cache.entryCount === 0" @click="controller?.clearMarketDataCache()">清除缓存</BaseButton>
          </SettingsRow>
        </section>
        <ChartColorSettings
          v-if="active === 'colors'"
          :settings="settings"
          :theme="theme"
          @colors="applyColors"
        />
      </div>
    </template>

    <template v-if="editor || hasEdits" #actions>
      <BaseButton v-if="editor" class="settings-reset" :disabled="!controller" @click="resetFields">重置本页</BaseButton>
      <BaseButton @click="emit('navigate', null)">取消</BaseButton>
      <BaseButton variant="primary" :disabled="!controller" @click="confirm">确定</BaseButton>
    </template>
  </SettingsDialog>
</template>

<script setup lang="ts">
  import { type ChartSettings, readSetting } from '@363045841yyt/klinechart-core/config'
  import type { ChartController } from '@363045841yyt/klinechart-core/controllers'
  import BaseButton from '@vue-src/components/common/button/BaseButton.vue'
  import ShortcutSettings from '@vue-src/components/shortcut/settings/ShortcutSettings.vue'
  import { getAgentCopy } from '@vue-src/features/agent/agent-copy/index.js'
  import { AGENT_SETTINGS } from '@vue-src/features/agent/workspace/impl/useAgentSettings.js'
  import { computed, defineAsyncComponent, inject, toRef } from 'vue'
  import './settings-page.css'
  import ChartColorSettings from './ChartColorSettings.vue'
  import ChartThemeSettings from './ChartThemeSettings.vue'
  import MarketConnectionsSettings from './MarketConnectionsSettings.vue'
  import SettingsDialog from './SettingsDialog.vue'
  import SettingsFieldRow from './SettingsFieldRow.vue'
  import SettingsRow from './SettingsRow.vue'
  import { useChartSettingsPages } from './useChartSettingsPages.js'
  import {
    agentSettingsGroups,
    type SettingsPageId,
    settingsGroups,
  } from './useSettingsNavigation.js'

  const props = defineProps<{
    controller: ChartController | null
    initialSettings?: ChartSettings
    page: SettingsPageId | null
  }>()
  const emit = defineEmits<{ navigate: [page: SettingsPageId | null] }>()
  const agent = inject(AGENT_SETTINGS, null)
  const agentGroups = computed(() =>
    agent ? agentSettingsGroups(getAgentCopy(agent.locale.value)) : undefined,
  )
  const agentPage = computed(() =>
    agentGroups.value?.flatMap((group) => group.pages).find((entry) => entry.id === props.page),
  )
  const groups = computed(() => settingsGroups(true, agentGroups.value))
  const AgentSettingsPage = defineAsyncComponent(
    () => import('@vue-src/features/agent/components/AgentSettingsPage.vue'),
  )
  const {
    settings,
    editor,
    groups: fieldGroups,
    theme,
    cache,
    cacheUsage,
    hasEdits,
    updateField,
    resetFields,
    applyFields,
    applyColors,
  } = useChartSettingsPages(
    toRef(props, 'controller'),
    () => props.page,
    () => props.initialSettings,
  )

  /** 一次提交会话内的图表草稿，然后关闭。 */
  function confirm(): void {
    applyFields()
    emit('navigate', null)
  }
</script>

<style scoped>
  .settings-reset { margin-inline-end: auto; }
  .settings-cache-usage { color: var(--klc-color-ui-muted); }
</style>
