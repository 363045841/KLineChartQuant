<!-- 新增警报弹窗：统一 NavigatorDialog 外壳、脚本历史层与品种搜索历史层。 -->
<template>
  <NavigatorDialog
    class="alert-draft-dialog"
    :open="open"
    :groups="groups"
    :target="addPageTarget"
    default-page="add"
    title="添加警报"
    back-label=""
    close-label="关闭"
    search-placeholder="搜索"
    search-empty-label="未找到匹配项"
    @close="close"
  >
    <template #detail>
      <p v-if="error" class="alert-draft__error" role="alert">
        <IconTablerAlertTriangle aria-hidden="true" />
        <span>{{ error }}</span>
      </p>

      <OverlayScrollArea class="alert-draft__scroll">
        <div class="alert-draft">
          <div class="alert-draft__section" role="group" :aria-labelledby="scriptLabelId">
            <h3 :id="scriptLabelId" class="alert-draft__section-title">警报脚本</h3>

            <SelectionField
              :value="selectedScript?.label ?? ''"
              placeholder="选择脚本"
              aria-haspopup="dialog"
              :aria-expanded="scriptPickerOpen"
              @click="openScriptPicker"
            />
          </div>

          <div class="alert-draft__section" role="group" :aria-labelledby="symbolLabelId">
            <h3 :id="symbolLabelId" class="alert-draft__section-title">触发品种</h3>

            <SymbolSelector
              variant="field"
              :symbol="instrument?.symbol ?? ''"
              :selected-item="instrument ?? undefined"
              :symbols="instruments"
              :search="searchSymbols"
              :aggregation-sources="aggregationSources"
              :enabled-source-names="enabledSourceNames"
              :show-watchlist-action="false"
              :show-manage-sources="false"
              @change="selectInstrument"
            />
          </div>
        </div>
      </OverlayScrollArea>

      <AlertScriptSelector
        :definition-id="selectedScript?.id ?? null"
        :definitions="definitions"
        @select="selectScript"
      />
    </template>

    <template #footer-end>
      <BaseButton variant="link" size="sm" @click="close">取消</BaseButton>
      <BaseButton variant="link" size="sm" :disabled="!canAdd" @click="submit">添加</BaseButton>
    </template>
  </NavigatorDialog>
</template>

<script setup lang="ts">
  import type { SymbolSpec } from '@363045841yyt/klinechart-core'
  import type { AlertService, DefinitionRegistry } from '@363045841yyt/klinechart-core/controllers'
  import AlertScriptSelector from '@vue-src/components/alert/AlertScriptSelector.vue'
  import BaseButton from '@vue-src/components/common/button/BaseButton.vue'
  import SelectionField from '@vue-src/components/common/form/SelectionField.vue'
  import NavigatorDialog from '@vue-src/components/common/navigation/NavigatorDialog.vue'
  import type {
    NavigatorGroup,
    NavigatorTarget,
  } from '@vue-src/components/common/navigation/types.js'
  import OverlayScrollArea from '@vue-src/components/common/scroll/OverlayScrollArea.vue'
  import type { SymbolItem } from '@vue-src/components/symbol/SymbolSelector.vue'
  import SymbolSelector from '@vue-src/components/symbol/SymbolSelector.vue'
  import { useAlertDraft } from '@vue-src/composables/alerts/useAlertDraft.js'
  import type { AggregationSourceDefinition } from '@vue-src/composables/market/useAggregationSources.js'
  import type { SymbolSearchFn } from '@vue-src/composables/symbol/useSymbolSearch.js'
  import { useOrProvideNavigationService } from '@vue-src/features/navigation/index.js'
  import { IconAlertTriangle as IconTablerAlertTriangle } from '@vue-src/icons/index.js'
  import { computed, useId, watch } from 'vue'
  import {
    closeAlertScriptSelectorLayer,
    hasAlertScriptSelectorLayer,
    openAlertScriptSelectorLayer,
  } from './impl/alertScriptSelectorNavigation.js'

  const props = defineProps<{
    open: boolean
    alerts: AlertService | null
    /** 新增时从注册表读取可选警报脚本目录。 */
    definitions: DefinitionRegistry
    /** 当前图表品种快照：新建默认使用它，允许切换。 */
    currentSpec: SymbolSpec | null
    /** 品种选择器共享的可搜索品种集合。 */
    instruments: readonly SymbolItem[]
    searchSymbols: SymbolSearchFn<SymbolItem>
    /** 警报聚合源定义，供品种选择器展示来源分组。 */
    aggregationSources: ReadonlyArray<AggregationSourceDefinition>
    /** 已启用的数据源名称。 */
    enabledSourceNames: ReadonlySet<string>
  }>()
  const emit = defineEmits<{ 'update:open': [open: boolean] }>()

  const {
    instrument,
    error,
    selectedScript,
    canAdd,
    reset,
    selectScript,
    selectInstrument,
    confirm,
  } = useAlertDraft({
    alerts: () => props.alerts,
    currentSpec: () => props.currentSpec,
  })

  const groups: readonly NavigatorGroup[] = [
    {
      id: 'alert',
      label: '警报',
      pages: [
        {
          id: 'add',
          label: '添加警报',
          icon: IconTablerAlertTriangle,
          keywords: ['警报'],
          items: [],
        },
      ],
    },
  ]
  const addPageTarget: NavigatorTarget = { page: 'add' }
  const navigation = useOrProvideNavigationService()
  const scriptPickerOpen = computed(() => hasAlertScriptSelectorLayer(navigation.layers.value))
  // 表单标签与脚本字段共享同一份可访问标签。
  const scriptLabelId = useId()
  const symbolLabelId = useId()

  watch(
    () => props.open,
    (open) => {
      if (open) {
        reset()
        return
      }
      closeAlertScriptSelectorLayer(navigation)
    },
  )

  /** 打开脚本选择历史层。 */
  function openScriptPicker(): void {
    openAlertScriptSelectorLayer(navigation)
  }

  function close(): void {
    closeAlertScriptSelectorLayer(navigation)
    emit('update:open', false)
  }

  function submit(): void {
    if (confirm()) close()
  }
</script>

<style scoped>
  .alert-draft__error {
    display: flex;
    align-items: flex-start;
    gap: var(--klc-space-8);
    margin: 0 0 var(--klc-space-8);
    padding: var(--klc-space-8) var(--klc-space-12);
    border-radius: var(--klc-radius-sm);
    background: var(--klc-color-ui-danger-background);
    color: var(--klc-color-ui-danger-text);
    font-size: var(--klc-text-12-font-size);
    line-height: var(--klc-text-12-line-height);
  }

  .alert-draft__error svg {
    flex: none;
    margin-top: 0.15em;
  }

  .alert-draft__scroll {
    flex: 1;
    min-block-size: 0;
  }

  .alert-draft {
    display: flex;
    flex-direction: column;
    gap: var(--klc-space-16);
    padding-block: var(--klc-space-8);
  }

  .alert-draft__section {
    display: flex;
    flex-direction: column;
    gap: var(--klc-space-8);
  }

  .alert-draft__section-title {
    margin: 0;
    font-size: var(--klc-text-12-font-size);
    line-height: var(--klc-text-12-line-height);
    color: var(--klc-color-ui-muted);
  }
</style>
