<!-- 源码预览与 npm 消费项目共用的正式工作台，不包含演示工具。 -->
<template>
  <SidePanelShell
    class="kline-workbench__content"
    :panels="panels"
    :initial-panel="initialPanel"
    :width-storage="widthStorage"
    :side-storage="sideStorage"
    :rail-footer="railFooter"
    :rail-hidden="mobileChrome"
    @rail-footer="openSettings()"
  >
    <template #chart>
      <div v-if="market.error.value" class="kline-workbench__market-error" role="alert">
        {{ market.error.value.message }}
        <BaseButton variant="link" size="sm" @click="market.retry">重试</BaseButton>
      </div>
      <KlineChart
        v-bind="{ ...chart, ...$attrs }"
        :runtime="runtime.market"
        :restore-layout="restoreLayout"
        :layout-storage-id="layoutStorageId"
        :symbols="market.symbols.value"
        :scripts-enabled="scripts"
        @controller-ready="onControllerReady"
        @theme-change="emit('theme-change', $event)"
      >
        <template #mobile-topbar-actions>
          <button
            v-if="agentPanel"
            type="button"
            class="mobile-topbar-action"
            :aria-label="agentPanel.label"
            @click="togglePanel(agentPanel.id)"
          >
            <component :is="agentPanel.icon" :size="24" aria-hidden="true" />
          </button>
          <MobilePanelMenu :panels="menuPanels" />
        </template>
      </KlineChart>
    </template>

    <template v-if="agent" #panel-agent="{ side, close }">
      <WorkbenchAgent
        :panel-side="side"
        @close="close"
      />
    </template>

    <template #panel-alert>
      <AlertPanel
        :controller="controller"
        :search-symbols="searchSymbols"
        :aggregation-sources="aggregationSources"
        :enabled-source-names="enabledSourceNameSet"
      />
    </template>

    <template #panel-watchlist>
      <WatchlistPanel @select="onWatchlistSelect" />
    </template>

    <template #panel-object-tree>
      <ObjectTreePanel :controller="controller" />
    </template>
  </SidePanelShell>
  <ApplicationSettings :controller="controller" :initial-settings="chart?.settings">
    <template v-if="$slots['source-management']" #source-management><slot name="source-management" /></template>
  </ApplicationSettings>
</template>

<script setup lang="ts">
  import '@vue-src/features/mobile-toolbar/impl/mobileTopbarAction.css'

  import type { ChartController } from '@363045841yyt/klinechart-core/controllers'
  import AlertPanel from '@vue-src/components/alert/AlertPanel.vue'
  import BaseButton from '@vue-src/components/common/button/BaseButton.vue'
  import type { NavigatorTarget } from '@vue-src/components/common/navigation/types.js'
  import ApplicationSettings from '@vue-src/components/settings/impl/ApplicationSettings.vue'
  import {
    openSettings as openSettingsInNavigation,
    provideSettingsHost,
  } from '@vue-src/components/settings/navigation/impl/settingsNavigation.js'
  import type { SettingsPageId } from '@vue-src/components/settings/types.js'
  import { provideMarketDataContext } from '@vue-src/composables/market/useMarketDataContext.js'
  import { provideHostShell } from '@vue-src/features/host-shell/index.js'
  import { provideLayoutMode } from '@vue-src/features/layout/index.js'
  import { provideNavigationService } from '@vue-src/features/navigation/index.js'
  import {
    IconBookmark24,
    IconSettings24 as IconSettings,
    IconSparkles,
    IconStack2,
    IconBell as IconTablerBell,
  } from '@vue-src/icons/index.js'
  import { computed, defineAsyncComponent, shallowRef } from 'vue'
  import KlineChart from '../../components/chart/KLineChart.vue'
  import WatchlistPanel from '../../components/watchlist/WatchlistPanel.vue'
  import { provideChartCommands } from '../../composables/commands/useCommands.js'
  import { useAggregationSources } from '../../composables/market/useAggregationSources.js'
  import { useMarketDataSourceCatalog } from '../../composables/market/useMarketDataSourceCatalog.js'
  import { useAppRuntime } from '../../composables/runtime/useAppRuntime.js'
  import { switchChartSymbol } from '../../composables/symbol/chartSymbolSwitch.js'
  import { createInstrumentSearch } from '../../composables/symbol/createInstrumentSearch.js'
  import type { SearchableSymbol } from '../../composables/symbol/useSymbolSearch.js'
  import { useToast } from '../../composables/toast/useToast.js'
  import { useDeviceEnvironment } from '../../composables/useDeviceEnvironment.js'
  import { provideWatchlist } from '../../composables/watchlist/useWatchlist.js'
  import ObjectTreePanel from '../../features/object-tree/ObjectTreePanel.vue'
  import {
    createSidePanelSideStorage,
    createSidePanelWidthStorage,
  } from '../../features/side-panel/impl/side-panel-storage.js'
  import { toggleSidePanel } from '../../features/side-panel/impl/sidePanelNavigation.js'
  import SidePanelShell from '../../features/side-panel/SidePanelShell.vue'
  import type { SidePanelDefinition } from '../../features/side-panel/types.js'
  import type { KlineWorkbenchProps } from '../types.js'
  import MobilePanelMenu from './MobilePanelMenu.vue'
  import { provideWorkbenchAgentSettings } from './provideWorkbenchAgentSettings.js'
  import { useWorkbenchMarket } from './useWorkbenchMarket.js'

  defineOptions({ inheritAttrs: false })
  const props = withDefaults(defineProps<KlineWorkbenchProps>(), {
    agent: true,
    scripts: true,
    initialAgentPanelOpen: false,
    restoreLayout: true,
    agentContextActive: true,
  })
  const emit = defineEmits<{
    'controller-ready': [controller: ChartController]
    'theme-change': [theme: 'light' | 'dark']
    error: [error: Error]
  }>()

  /** 侧边菜单：Agent、警报、自选股、对象树；警报和 Agent 一样按功能开关决定是否出现。 */
  const AGENT_PANEL_ID = 'agent'
  const ALERT_PANEL_ID = 'alert'
  const WATCHLIST_PANEL_ID = 'watchlist'
  const OBJECT_TREE_PANEL_ID = 'object-tree'
  const panels = computed<ReadonlyArray<SidePanelDefinition>>(() => [
    ...(props.agent ? [{ id: AGENT_PANEL_ID, label: 'Agent', icon: IconSparkles }] : []),
    ...(props.scripts ? [{ id: ALERT_PANEL_ID, label: '警报', icon: IconTablerBell }] : []),
    { id: WATCHLIST_PANEL_ID, label: '自选股', icon: IconBookmark24 },
    { id: OBJECT_TREE_PANEL_ID, label: '对象树', icon: IconStack2 },
  ])
  const initialPanel = props.agent && props.initialAgentPanelOpen ? AGENT_PANEL_ID : null
  /** 顶部独立 Agent 入口与聚合菜单其余面板分组，避免 Agent 在菜单里重复出现。 */
  const agentPanel = computed(() => panels.value.find((panel) => panel.id === AGENT_PANEL_ID))
  const menuPanels = computed(() => panels.value.filter((panel) => panel.id !== AGENT_PANEL_ID))

  const controller = shallowRef<ChartController | null>(null)
  const navigation = provideNavigationService()
  provideHostShell()
  provideLayoutMode()
  provideSettingsHost()

  /** 工作台设置入口遵循公共目标语义：省略打开根屏，null 关闭，传目标直接打开详情。 */
  function openSettings(target?: NavigatorTarget<SettingsPageId> | null): void {
    openSettingsInNavigation(navigation, target)
  }
  if (props.agent)
    provideWorkbenchAgentSettings(
      () => controller.value,
      () => props.agentContextActive,
    )
  const deviceEnvironment = useDeviceEnvironment()
  const mobileChrome = computed(() => deviceEnvironment.value.deviceType !== 'desktop')
  /** 移动端设置入口统一由底部工具栏承载，右侧栏只保留桌面入口，避免重复按钮。 */
  const railFooter = computed(() =>
    mobileChrome.value ? undefined : ({ label: '设置', icon: IconSettings } as const),
  )

  /** 顶部 Agent 按钮与面板聚合菜单共用侧栏同一份导航层切换逻辑。 */
  function togglePanel(panelId: string): void {
    toggleSidePanel(navigation, panelId)
  }
  // 命令表由工作台创建：图表与侧栏面板共用同一份，快捷键作用域仍绑定图表根元素。
  provideChartCommands()
  const WorkbenchAgent = defineAsyncComponent(() => import('./WorkbenchAgent.vue'))
  // 自选股状态在工作台根部创建一次，图表与面板共享同一份，独立挂载的图表不受影响。
  provideWatchlist()
  const widthStorage = createSidePanelWidthStorage()
  const sideStorage = createSidePanelSideStorage()
  const toast = useToast()
  const runtime = useAppRuntime()
  const market = useWorkbenchMarket(props, runtime.market.market, (error) => emit('error', error))
  provideMarketDataContext(market.context)
  const aggregationSources = useMarketDataSourceCatalog(market.context)
  const { enabledNames: enabledSourceNames, enabledNameSet: enabledSourceNameSet } =
    useAggregationSources(aggregationSources, market.context)
  const searchSymbols = createInstrumentSearch(market.context, () => enabledSourceNames.value)
  void market.initialize()

  /** 对外转发同一个图表控制器，Agent 和宿主不再各自组装图表。 */
  function onControllerReady(value: ChartController): void {
    controller.value = value
    emit('controller-ready', value)
  }

  /** 自选股点行：与工具栏选品种共用同一套切换实现。 */
  function onWatchlistSelect(item: SearchableSymbol): void {
    const current = controller.value
    if (!current) return
    try {
      switchChartSymbol(current, item)
    } catch (error) {
      toast.show({
        message: error instanceof Error ? error.message : '切换品种失败',
        tone: 'danger',
      })
    }
  }

  defineExpose({ getController: () => controller.value, openSettings })
</script>

<style>
  .kline-workbench__content {
    position: relative;
    width: 100%;
    height: 100%;
    min-width: 0;
    min-height: 0;
    --kmap-chart-width: 100%;
    --kmap-chart-height: 100%;
  }
  .kline-workbench__market-error {
    position: absolute;
    inset: 0 0 auto;
    z-index: 1;
  }
</style>
