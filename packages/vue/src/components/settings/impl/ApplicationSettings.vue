<!-- 图表与工作台的设置宿主，统一组合行情、Agent、外观、关于和图表子页。 -->
<template>
  <NavigatorDialog
    class="settings-dialog settings-scope"
    :open="isOpen"
    :target="target"
    :groups="groups"
    :detail-header-title="detailHeaderTitle"
    :default-page="DEFAULT_PAGE"
    @select="select"
    @back="back"
    @close="close"
    title="设置"
    back-label="返回"
    close-label="关闭"
    search-placeholder="搜索设置"
    search-empty-label="无匹配结果"
  >
    <template #detail="{ page }">
      <MarketConnectionsSettings v-if="page.id === 'connections'">
        <template v-if="$slots['source-management']" #source-management><slot name="source-management" /></template>
      </MarketConnectionsSettings>
      <AgentSettingsPage
        v-else-if="agent && activeAgentPage"
        :page="activeAgentPage"
        :settings="agent"
      />
      <ShortcutSettings v-else-if="page.id === 'shortcuts'" />
      <AboutSettings v-else-if="page.id === 'about'" />
      <div v-else class="settings-page" :inert="controller ? undefined : true">
        <ChartThemeSettings
          v-if="page.id === 'theme'"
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
        <section v-if="page.id === 'cache' && cache" class="settings-group">
          <h4 class="settings-group-title">用量</h4>
          <SettingsRow :label="CACHE_USAGE_ITEM.label" :item-id="CACHE_USAGE_ITEM.id">
            <span class="settings-hint">{{ cacheUsage }}</span>
            <BaseButton variant="link" size="sm" :disabled="cache.entryCount === 0" @click="controller?.clearMarketDataCache()">清除缓存</BaseButton>
          </SettingsRow>
        </section>
        <ChartColorSettings
          v-if="page.id === 'colors'"
          :settings="settings"
          :theme="theme"
          @colors="applyColors"
        />
      </div>
    </template>

    <template v-if="editor" #footer-start>
      <BaseButton variant="link" size="sm" :disabled="!controller" @click="resetFields">重置本页</BaseButton>
    </template>
  </NavigatorDialog>
</template>

<script setup lang="ts">
  import { type ChartSettings, readSetting } from '@363045841yyt/klinechart-core/config'
  import type { ChartController } from '@363045841yyt/klinechart-core/controllers'
  import BaseButton from '@vue-src/components/common/button/BaseButton.vue'
  import type { NavigatorPageDescriptor } from '@vue-src/components/common/navigation/types.js'
  import ShortcutSettings from '@vue-src/components/shortcut/settings/ShortcutSettings.vue'
  import { getAgentCopy } from '@vue-src/features/agent/agent-copy/index.js'
  import { AGENT_SETTINGS } from '@vue-src/features/agent/workspace/impl/useAgentSettings.js'
  import { computed, defineAsyncComponent, inject, toRef } from 'vue'
  import { useSettingsLayer } from '../navigation/impl/settingsNavigation.js'
  import type { AgentSettingsPageId, SettingsPageId } from '../types.js'
  import './settings-dialog.css'
  import './settings-jump.css'
  import './settings-page.css'
  import NavigatorDialog from '@vue-src/components/common/navigation/NavigatorDialog.vue'
  import AboutSettings from './AboutSettings.vue'
  import ChartColorSettings from './ChartColorSettings.vue'
  import ChartThemeSettings from './ChartThemeSettings.vue'
  import MarketConnectionsSettings from './MarketConnectionsSettings.vue'
  import SettingsFieldRow from './SettingsFieldRow.vue'
  import SettingsRow from './SettingsRow.vue'
  import {
    agentSettingsGroups,
    CACHE_USAGE_ITEM,
    createSettingsGroups,
    isAgentSettingsPageId,
  } from './settingsCatalog.js'
  import { useChartSettingsPages } from './useChartSettingsPages.js'
  import { useSettingsJump } from './useSettingsJump.js'

  /** 宽屏 Navigator 根屏展示的默认设置页。 */
  const DEFAULT_PAGE: SettingsPageId = 'main'

  /** 设置详情页头部沿用当前页面标签，根页保持通用标题。 */
  function detailHeaderTitle(page: NavigatorPageDescriptor): string {
    return page.label
  }

  const props = defineProps<{
    controller: ChartController | null
    initialSettings?: ChartSettings
  }>()
  const { layer, isOpen, target, select, back, close } = useSettingsLayer()
  useSettingsJump({
    target: () => target.value,
  })
  const agent = inject(AGENT_SETTINGS, null)
  const activePage = computed<SettingsPageId | null>(() => {
    const current = layer.value
    if (!current) return null
    return current.target?.page ?? DEFAULT_PAGE
  })
  const activeAgentPage = computed<AgentSettingsPageId | null>(() => {
    const page = activePage.value
    return agent && isAgentSettingsPageId(page) ? page : null
  })
  const agentGroups = computed(() =>
    agent ? agentSettingsGroups(getAgentCopy(agent.locale.value)) : undefined,
  )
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
    updateField,
    resetFields,
    applyColors,
  } = useChartSettingsPages(
    toRef(props, 'controller'),
    () => activePage.value,
    () => props.initialSettings,
  )
  const groups = computed(() =>
    createSettingsGroups({ chart: settings.value, agentGroups: agentGroups.value }),
  )
</script>
