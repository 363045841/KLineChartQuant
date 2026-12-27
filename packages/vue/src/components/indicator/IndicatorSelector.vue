<!-- 指标选择弹窗：公共 NavigatorDialog 承载目录与详情，右侧列表复用设置列表模型。 -->
<template>
  <div class="indicator-selector">
    <NavigatorDialog
      class="indicator-selector-dialog"
      :open="selectorOpen"
      :target="selectorTarget"
      :groups="groups"
      default-page="indicators"
      @select="selectPage"
      @back="backPage"
      title="指标"
      back-label="返回"
      close-label="关闭"
      search-placeholder="搜索指标名称..."
      search-empty-label="未找到匹配的指标"
      @close="closeMenu"
    >
      <template #detail="{ page }">
        <div ref="listRoot" class="indicator-list" :data-indicator-page="page.id">
          <header class="indicator-list__header">
            <h3 class="indicator-list__title">{{ page.label }}</h3>
            <BaseButton
              v-if="scriptsEnabled !== false && page.id === INDICATOR_SELECTOR_SECTIONS.scripts"
              @click="createScript"
            >
              新建脚本
            </BaseButton>
          </header>
          <p v-if="removalError" class="indicator-list__error" role="alert">
            {{ removalError }}
          </p>
          <ul
            v-if="pageItems(page).length > 0"
            class="settings-list__items indicator-list__items"
            role="list"
            :aria-label="`${page.label}列表`"
          >
            <li
              v-for="indicator in pageItems(page)"
              :key="indicator.id"
              class="settings-list__row indicator-row"
              :data-indicator-id="indicator.id"
            >
              <button
                type="button"
                class="indicator-row__main"
                :aria-pressed="isActive(indicator.id)"
                @click="toggleIndicator(indicator.id)"
              >
                <span class="settings-list__identity">
                  <span class="settings-list__title-row">
                    <span class="settings-list__title">{{ indicator.label }}</span>
                    <span
                      v-if="indicator.name && indicator.name !== indicator.label"
                      class="indicator-row__name"
                    >
                      {{ indicator.name }}
                    </span>
                  </span>
                </span>
              </button>
              <span class="settings-list__actions">
                <BaseChip class="indicator-row__role">{{ roleLabel(indicator) }}</BaseChip>
                <BaseChip class="indicator-row__actions">
                  <BasePopover
                    v-if="indicator.description"
                    :label="`${indicator.name} 指标说明`"
                    role="note"
                    placement="auto"
                    trigger="click"
                  >
                    <template #trigger="{ props: triggerProps }">
                      <BaseIconButton
                        size="xs"
                        class="item-info-btn"
                        :label="`查看指标说明：${indicator.name}`"
                        v-bind="triggerProps"
                      >
                        <IconTablerInfoCircle aria-hidden="true" />
                      </BaseIconButton>
                    </template>
                    <p class="modal-list-description__title">{{ indicator.name }}</p>
                    <p class="modal-list-description">{{ indicator.description }}</p>
                  </BasePopover>
                  <BaseTooltip
                    v-if="scriptsEnabled !== false"
                    content="编辑脚本"
                    placement="top"
                  >
                    <BaseIconButton
                      class="indicator-row__action"
                      :label="`编辑脚本：${indicator.name}`"
                      :disabled="indicator.source !== 'script'"
                      @click="editScript(indicator.id)"
                    >
                      <IconTablerCode aria-hidden="true" />
                    </BaseIconButton>
                  </BaseTooltip>
                  <BaseTooltip
                    v-if="indicator.source === 'script' && canRemove(indicator.id)"
                    content="删除脚本"
                    placement="top"
                  >
                    <BaseIconButton
                      class="indicator-row__action"
                      tone="danger"
                      :label="`删除脚本：${indicator.name}`"
                      :disabled="removing !== null"
                      @click="removeScript(indicator.id)"
                    >
                      <IconTablerTrash aria-hidden="true" />
                    </BaseIconButton>
                  </BaseTooltip>
                  <BaseTooltip content="编辑参数" placement="top">
                    <BaseIconButton
                      class="indicator-row__action"
                      :label="`编辑参数：${indicator.name}`"
                      :disabled="!indicator.inputs?.length"
                      @click="showParams(indicator.id)"
                    >
                      <IconTablerSettings aria-hidden="true" />
                    </BaseIconButton>
                  </BaseTooltip>
                  <BaseIconButton
                    class="indicator-row__action indicator-row__favorite"
                    :label="`${favoriteSet.has(indicator.id) ? '取消收藏' : '收藏'}：${indicator.label}`"
                    :aria-pressed="favoriteSet.has(indicator.id)"
                    :disabled="!chartController"
                    @click="toggleFavorite(indicator.id)"
                  >
                    <IconTablerStarFilled
                      v-if="favoriteSet.has(indicator.id)"
                      aria-hidden="true"
                    />
                    <IconTablerStar v-else aria-hidden="true" />
                  </BaseIconButton>
                </BaseChip>
                <span v-if="isActive(indicator.id)" class="indicator-row__check" aria-hidden="true">
                  <IconTablerCheck />
                </span>
              </span>
            </li>
          </ul>
          <ModalListEmptyState v-else :title="emptyTitle(page)" :search-empty="false" />
        </div>
      </template>
    </NavigatorDialog>

    <ParamsDialog
      v-if="currentIndicator"
      :visible="paramsVisible"
      :definition-name="currentIndicatorName"
      :description="currentIndicator.description"
      :params="effectiveParams"
      :values="paramValues"
      @close="paramsVisible = false"
      @reset="selectVisibility('all')"
      @confirm="onParamsConfirm"
    >
      <template v-if="instancePeriod" #after-params>
        <div class="indicator-timeframe-visibility">
          <FormRow :for-id="timeframeControlId">
            <template #label>{{ TIMEFRAME_VISIBILITY_LABEL }}</template>
            <DropMenu
              :label="TIMEFRAME_VISIBILITY_LABEL"
              :trigger-value="visibilityLabel"
              :groups="visibilityGroups"
              :tooltip="false"
              trigger-variant="field"
              :trigger-id="timeframeControlId"
              @select="(_group, item) => selectVisibility(item)"
            />
          </FormRow>
        </div>
      </template>
    </ParamsDialog>
  </div>
</template>

<script setup lang="ts">
  import '@vue-src/components/common/dialog/modal-list.css'
  import '@vue-src/components/common/dialog/modal-list-item.css'
  import '@vue-src/components/settings/impl/settings-list.css'

  import {
    type ChartController,
    createIndicatorCatalog,
    findIndicatorDefinition as findFromRegistry,
    INDICATOR_ROLE,
    type IndicatorDefinition,
    type IndicatorRole,
    type LegendEntry,
  } from '@363045841yyt/klinechart-core/controllers'
  import type { TimeframeVisibility } from '@363045841yyt/klinechart-plot-contracts'
  import { AUTO_PERIOD, formatKLinePeriod } from '@363045841yyt/klinechart-plot-contracts'
  import BaseChip from '@vue-src/components/common/BaseChip.vue'
  import BaseButton from '@vue-src/components/common/button/BaseButton.vue'
  import BaseIconButton from '@vue-src/components/common/button/BaseIconButton.vue'
  import ModalListEmptyState from '@vue-src/components/common/dialog/ModalListEmptyState.vue'
  import FormRow from '@vue-src/components/common/form/FormRow.vue'
  import DropMenu from '@vue-src/components/common/menu/DropMenu.vue'
  import NavigatorDialog from '@vue-src/components/common/navigation/NavigatorDialog.vue'
  import type {
    NavigatorPageDescriptor,
    NavigatorTarget,
  } from '@vue-src/components/common/navigation/types.js'
  import {
    hasNavigatorLayer,
    navigatorLayerTarget,
    pushNavigatorLayer,
  } from '@vue-src/components/common/navigation/impl/navigatorLayer.js'
  import BasePopover from '@vue-src/components/common/overlay/BasePopover.vue'
  import BaseTooltip from '@vue-src/components/common/overlay/BaseTooltip.vue'
  import ParamsDialog from '@vue-src/components/params/impl/ParamsDialog.vue'
  import { isKLineLevel } from '@vue-src/components/toolbar/kLineLevel.js'
  import { SCRIPT_SOURCE_STORE_KEY } from '@vue-src/composables/chart/scriptEditor/types.js'
  import {
    resolveTimeframeVisibility,
    TIMEFRAME_VISIBILITY_LABEL,
    timeframeVisibilityItems,
  } from '@vue-src/composables/chart/useTimeframeVisibilityMenu.js'
  import { useIndicatorSelectorModel } from '@vue-src/composables/indicator/useIndicatorSelectorModel.js'
  import { useScriptRemoval } from '@vue-src/composables/indicator/useScriptRemoval.js'
  import { closeIndicatorSelector } from './impl/indicatorSelectorNavigation.js'
  import { useNavigationService } from '@vue-src/features/navigation/index.js'
  import {
    IconCheck as IconTablerCheck,
    IconCode as IconTablerCode,
    IconInfoCircle as IconTablerInfoCircle,
    IconSettings as IconTablerSettings,
    IconStar as IconTablerStar,
    IconStarFilled as IconTablerStarFilled,
    IconTrash as IconTablerTrash,
  } from '@vue-src/icons/index.js'
  import { coreSignalToVueRef } from '@vue-src/utils/signalBridge.js'
  import { computed, inject, nextTick, ref, shallowRef, useId, useTemplateRef, watch } from 'vue'
  import { INDICATOR_SELECTOR_SECTIONS } from './types.js'

  const props = defineProps<{
    /** 共享运行时定义注册表；目录由它投影。 */
    definitions: import('@363045841yyt/klinechart-core').DefinitionRegistry
    chartController?: ChartController | null
    scriptsEnabled?: boolean
    activeIndicators?: string[]
    indicatorParams?: Record<string, Record<string, unknown>>
    replacePaneId?: string | null
    /** 替换目标所在位置；与 replacePaneId 同时提供。 */
    replaceRole: IndicatorRole
  }>()

  const emit = defineEmits<{
    toggle: [indicatorId: string, active: boolean]
    updateParams: [indicatorId: string, params: Record<string, number | string | boolean>]
    replace: [paneId: string, indicatorId: string]
    /** 请求打开该脚本指标的代码编辑器，由宿主图表组件负责弹窗。 */
    editCode: [indicatorId: string]
    createScript: []
    close: []
  }>()

  const navigation = useNavigationService()
  const listRoot = useTemplateRef<HTMLElement>('listRoot')
  const catalog = coreSignalToVueRef(createIndicatorCatalog(props.definitions))
  const availableIndicators = computed<readonly IndicatorDefinition[]>(() => {
    const indicators = props.replacePaneId
      ? catalog.value.filter((indicator) => indicator.role === props.replaceRole)
      : catalog.value
    return props.scriptsEnabled === false
      ? indicators.filter((indicator) => indicator.source !== 'script')
      : indicators
  })
  const { groups, favoriteSet, toggleFavorite } = useIndicatorSelectorModel(
    computed(() => props.chartController ?? null),
    availableIndicators,
    computed(() => props.scriptsEnabled !== false),
  )
  const { removing, removalError, canRemove, removeScript } = useScriptRemoval(
    inject(SCRIPT_SOURCE_STORE_KEY, undefined),
  )

  const selectorOpen = computed(() => hasNavigatorLayer(navigation.layers.value, 'indicatorSelector'))
  const selectorTarget = computed(() =>
    navigatorLayerTarget(navigation.layers.value, 'indicatorSelector'),
  )
  /** 导航目标压入指标选择器历史层。 */
  function selectPage(target: NavigatorTarget): void {
    pushNavigatorLayer(navigation, 'indicatorSelector', target)
  }
  /** 从列表页返回 Navigator。 */
  function backPage(): void {
    navigation.pop()
  }

  // 从搜索结果进入列表时滚动到目标指标，保持当前焦点在详情区。
  watch(
    () => selectorTarget.value?.item ?? null,
    async (item) => {
      if (!item) return
      await nextTick()
      listRoot.value
        ?.querySelector<HTMLElement>(`[data-indicator-id="${CSS.escape(item)}"]`)
        ?.scrollIntoView?.({ block: 'center' })
    },
    { flush: 'post' },
  )

  type IndicatorDefinitionView = NonNullable<ReturnType<typeof findFromRegistry>>

  /** 参数弹窗的一次会话：目录项参数与图例实例设置走不同分支。 */
  type ParamsSession =
    | {
        readonly kind: 'catalog'
        readonly definitionId: string
        readonly indicator: IndicatorDefinitionView
      }
    | {
        readonly kind: 'instance'
        readonly indicator: IndicatorDefinitionView
        readonly chart: ChartController
        readonly entry: Extract<LegendEntry, { kind: 'indicator' }>
        readonly period: string | null
        readonly visibilityDraft?: TimeframeVisibility
      }

  const paramsSession = shallowRef<ParamsSession | null>(null)
  const paramsVisible = ref(false)
  /** 时间周期可见性行的按钮 id，供 FormRow 的可见标签关联。 */
  const timeframeControlId = useId()
  /** 会话在关闭后保留到退场结束；下一次打开整体替换。 */
  const currentIndicator = computed(() => paramsSession.value?.indicator)
  const instancePeriod = computed(() =>
    paramsSession.value?.kind === 'instance' ? paramsSession.value.period : null,
  )
  const visibility = computed(() => {
    const session = paramsSession.value
    return session?.kind === 'instance'
      ? (session.visibilityDraft ?? session.entry.timeframeVisibility)
      : undefined
  })
  const visibilityLabel = computed(() => {
    const rule = visibility.value
    if (!rule || rule.mode === 'all') return '所有时间周期'
    const period =
      isKLineLevel(rule.period) && rule.period !== 'timeshare' && rule.period !== '5daytimeshare'
        ? formatKLinePeriod(rule.period)
        : rule.period
    switch (rule.mode) {
      case 'above':
        return `${period}及以上`
      case 'below':
        return `${period}及以下`
      case 'current':
        return `仅${period}`
    }
  })
  const visibilityGroups = computed(() => [
    { id: 'visibility', label: '', items: timeframeVisibilityItems([visibility.value]) },
  ])
  /** 参数弹窗标题优先用长名称，缺省回落到列表标签。 */
  const currentIndicatorName = computed(
    () => currentIndicator.value?.name ?? currentIndicator.value?.label ?? '',
  )
  /** 当前会话图表声明的可用周期；周期参数选项由这条能力事实解析，不读全局清单。 */
  const supportedPeriods = computed<readonly string[]>(() => {
    const session = paramsSession.value
    const chart = session?.kind === 'instance' ? session.chart : (props.chartController ?? null)
    if (chart === null) return []
    const spec = chart.symbols.peek()[0]
    return spec === undefined ? [] : chart.supportedBarPeriods(spec)
  })
  /** 参数面板的生效字段：周期输入的选项由能力声明与脚本声明解析成明确集合。 */
  const effectiveParams = computed(() => {
    const supported = supportedPeriods.value
    const allowed = new Set(supported)
    return (currentIndicator.value?.inputs ?? []).map((param) => {
      const periodInput = param.periodInput
      if (periodInput === undefined) return param
      const declared =
        periodInput.scope === 'capability'
          ? supported
          : (param.options ?? []).map((item) => item.value)
      const values = declared.filter((value) =>
        value === AUTO_PERIOD ? periodInput.allowAuto : allowed.has(value),
      )
      if (
        periodInput.allowAuto &&
        periodInput.scope === 'capability' &&
        !values.includes(AUTO_PERIOD)
      ) {
        values.unshift(AUTO_PERIOD)
      }
      if (values.length === 0) return { ...param, kind: 'text' as const }
      return {
        ...param,
        kind: 'select' as const,
        options: values.map((value) => ({
          value,
          label: value === AUTO_PERIOD ? '自动' : formatKLinePeriod(value),
        })),
      }
    })
  })

  /** 按条目 ID 回查注册表定义，列表与搜索共用同一目录来源。 */
  function pageItems(page: NavigatorPageDescriptor): IndicatorDefinitionView[] {
    return page.items.flatMap((item) => {
      const definition = findFromRegistry(props.definitions, item.id)
      return definition ? [definition] : []
    })
  }

  /** 分组空态文案由稳定页面 ID 决定，不与搜索命中态混用。 */
  function emptyTitle(page: NavigatorPageDescriptor): string {
    if (page.id === INDICATOR_SELECTOR_SECTIONS.favorites) return '暂无收藏指标'
    if (page.id === INDICATOR_SELECTOR_SECTIONS.scripts) return '暂无用户自定义脚本'
    return '暂无可用指标'
  }

  function roleLabel(indicator: IndicatorDefinitionView): string {
    return indicator.role === INDICATOR_ROLE.MAIN ? '主图' : '副图'
  }

  function isActive(indicatorId: string): boolean {
    return props.activeIndicators?.includes(indicatorId) ?? false
  }

  /** 切换指标启用状态；替换模式只发射替换事件并关闭选择器。 */
  function toggleIndicator(indicatorId: string) {
    if (props.replacePaneId) {
      const indicator = findFromRegistry(props.definitions, indicatorId)
      if (!indicator || indicator.role !== props.replaceRole) return
      if (isActive(indicatorId)) return
      emit('replace', props.replacePaneId, indicatorId)
      closeMenu()
      return
    }
    emit('toggle', indicatorId, !isActive(indicatorId))
  }

  function showParams(indicatorId: string) {
    const indicator = findFromRegistry(props.definitions, indicatorId)
    if (!indicator?.inputs?.length) return
    paramsSession.value = { kind: 'catalog', definitionId: indicatorId, indicator }
    paramsVisible.value = true
  }

  function showInstanceSettings(instanceId: string, period: string | null) {
    const chart = props.chartController
    const entry = chart?.legend.get(instanceId)
    if (!chart || entry?.kind !== 'indicator') return
    const indicator = findFromRegistry(props.definitions, entry.definitionId)
    if (!indicator || (period === null && !indicator.inputs?.length)) return
    paramsSession.value = { kind: 'instance', indicator, chart, entry, period }
    paramsVisible.value = true
  }

  function selectVisibility(itemId: string) {
    const session = paramsSession.value
    if (session?.kind !== 'instance' || !session.period) return
    const rule = resolveTimeframeVisibility(itemId, session.period)
    if (rule) paramsSession.value = { ...session, visibilityDraft: rule }
  }

  /** 请求宿主打开脚本代码编辑器；打开动作与图例的编辑脚本共用同一会话。 */
  function createScript() {
    closeMenu()
    emit('createScript')
  }

  /** 打开当前脚本文档，官方身份由编辑器提供只读展示。 */
  function editScript(indicatorId: string) {
    const indicator = findFromRegistry(props.definitions, indicatorId)
    if (indicator?.source !== 'script') return
    closeMenu()
    emit('editCode', indicatorId)
  }

  /** 关闭选择器并通知宿主清除一次性的 Pane 替换目标。 */
  function closeMenu() {
    closeIndicatorSelector(navigation)
    emit('close')
  }

  const paramValues = computed<Record<string, number | string | boolean>>(() => {
    const indicator = currentIndicator.value
    if (!indicator?.inputs) return {}

    const defaultInputs: Record<string, number | string | boolean> = {}
    for (const p of indicator.inputs) {
      defaultInputs[p.path] = p.default ?? p.options?.[0]?.value ?? p.min ?? 1
    }

    const session = paramsSession.value
    const userParams =
      session?.kind === 'instance'
        ? session.entry.params
        : (props.indicatorParams?.[indicator.id] ?? {})
    const result: Record<string, number | string | boolean> = { ...defaultInputs }

    for (const [key, value] of Object.entries(userParams)) {
      if (typeof value === 'number' || typeof value === 'string' || typeof value === 'boolean') {
        result[key] = value
      }
    }

    return result
  })

  function onParamsConfirm(values: Record<string, number | string | boolean>) {
    const session = paramsSession.value
    if (session?.kind === 'instance' && session.chart === props.chartController) {
      const entry = session.chart.legend.get(session.entry.id)
      if (entry?.kind === 'indicator' && entry.definitionId === session.entry.definitionId) {
        const edits = Object.entries(values).filter(
          ([key, value]) => paramValues.value[key] !== value,
        )
        const visibilityDraft = session.visibilityDraft
        if (edits.length > 0 || visibilityDraft) {
          session.chart.legend.update(entry.id, {
            ...(edits.length > 0
              ? { params: { ...entry.params, ...Object.fromEntries(edits) } }
              : {}),
            ...(visibilityDraft ? { timeframeVisibility: visibilityDraft } : {}),
          })
        }
      }
    } else if (session?.kind === 'catalog') {
      emit('updateParams', session.definitionId, values)
    }
    paramsVisible.value = false
  }

  defineExpose({
    openParams: showParams,
    openInstanceSettings: showInstanceSettings,
  })
</script>

<style>
  .indicator-selector {
    display: none;
  }

  .indicator-timeframe-visibility {
    margin-inline: var(--base-modal-content-inset);
    padding-block: var(--klc-space-8);
  }

  .indicator-list {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: var(--klc-space-8);
    min-inline-size: 0;
  }

  .indicator-list__header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--klc-space-8);
    min-block-size: calc(var(--klc-space-32) + var(--klc-space-4));
  }

  .indicator-list__title {
    margin: 0;
    color: var(--klc-color-ui-text);
    font-size: var(--klc-text-16-font-size);
    font-weight: var(--klc-font-weight-brand);
    line-height: var(--klc-text-16-line-height);
  }

  .indicator-list__error {
    margin: 0;
    color: var(--klc-color-ui-danger-text);
    font-size: var(--klc-text-12-font-size);
    line-height: var(--klc-text-12-line-height);
  }

  .indicator-list__items {
    display: grid;
    gap: var(--klc-space-4);
  }

  .indicator-row {
    align-items: center;
    justify-content: flex-start;
    gap: var(--klc-space-8) var(--klc-space-12);
    padding-block: var(--klc-space-4);
  }

  .indicator-row__main {
    display: flex;
    flex: 1 1 var(--settings-list-identity-basis, var(--klc-space-160));
    min-inline-size: 0;
    padding: var(--klc-space-4) 0;
    border: 0;
    background: transparent;
    color: inherit;
    font: inherit;
    text-align: start;
    cursor: pointer;
  }

  .indicator-row__main:focus-visible {
    border-radius: var(--klc-radius-sm);
    outline: 2px solid var(--klc-color-ui-focus);
    outline-offset: 2px;
  }

  .indicator-row__name {
    display: block;
    overflow: hidden;
    color: var(--klc-color-ui-muted);
    font-size: var(--klc-text-11-font-size);
    line-height: var(--klc-text-12-line-height);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .indicator-row__actions {
    gap: var(--klc-space-2);
    padding: var(--klc-space-2);
  }

  .indicator-row__actions .base-chip__label {
    display: flex;
    align-items: center;
    gap: var(--klc-space-2);
    overflow: visible;
  }

  .indicator-row__role {
    display: inline-flex;
    align-items: center;
    block-size: calc(var(--indicator-row-button-size) + 2 * var(--klc-space-2));
    padding-block: 0;
    white-space: nowrap;
  }

  .indicator-row .settings-list__actions {
    --indicator-row-button-size: var(--klc-space-24);
  }

  .indicator-row__action,
  .indicator-row__favorite {
    --base-icon-button-size: var(--indicator-row-button-size);
    --base-icon-button-icon-size: var(--klc-space-16);
  }

  .indicator-row__favorite[aria-pressed='true'] {
    color: var(--klc-color-ui-text);
  }

  .indicator-row__check {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    inline-size: var(--klc-space-24);
    block-size: var(--klc-space-24);
    color: var(--klc-color-ui-text);
  }

  .indicator-row__actions .base-icon-button:focus-visible,
  .indicator-row__main:focus-visible {
    outline: 2px solid var(--klc-color-ui-focus);
    outline-offset: -2px;
  }

  .navigator-dialog[data-dialog-layout='compact'] .indicator-row__main {
    flex-basis: 100%;
  }

  .navigator-dialog[data-dialog-layout='compact'] .indicator-row {
    gap: var(--klc-space-4) var(--klc-space-8);
    padding-block: var(--klc-space-8);
  }

  .navigator-dialog[data-dialog-layout='compact'] .indicator-row .settings-list__actions {
    --indicator-row-button-size: calc(var(--klc-space-40) + var(--klc-space-4));
  }

  .navigator-dialog[data-dialog-layout='compact'] .indicator-row__actions .base-icon-button,
  .navigator-dialog[data-dialog-layout='compact'] .indicator-row__check {
    --base-icon-button-size: var(--indicator-row-button-size);
    --base-icon-button-icon-size: var(--klc-space-16);
    inline-size: var(--indicator-row-button-size);
    block-size: var(--indicator-row-button-size);
  }
</style>
