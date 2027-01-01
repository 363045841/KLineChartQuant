<!-- 警报脚本选择弹窗：公共 NavigatorDialog 承载历史层、脚本搜索与列表。 -->
<template>
  <NavigatorDialog
    class="alert-script-selector"
    :open="isOpen"
    :groups="groups"
    :target="target"
    default-page="scripts"
    title="选择警报脚本"
    back-label="返回"
    close-label="关闭"
    search-placeholder="搜索警报脚本..."
    search-empty-label="未找到匹配的警报脚本"
    @select="selectTarget"
    @back="back"
    @close="close"
  >
    <template #detail>
      <ul
        v-if="scripts.length > 0"
        class="settings-list__items alert-script-selector__list"
        role="list"
        aria-label="警报脚本列表"
      >
        <li
          v-for="script in scripts"
          :key="script.id"
          class="settings-list__row alert-script-row"
        >
          <button
            type="button"
            class="alert-script-row__main"
            :aria-current="script.id === definitionId ? 'true' : undefined"
            @click="chooseScript(script)"
          >
            <span class="settings-list__identity">
              <span class="settings-list__title-row">
                <span class="settings-list__title">{{ script.label }}</span>
                <span
                  v-if="script.name && script.name !== script.label"
                  class="alert-script-row__name"
                >
                  {{ script.name }}
                </span>
              </span>
            </span>
          </button>
          <span class="settings-list__actions">
            <BasePopover
              v-if="script.description"
              :label="`${script.name} 指标说明`"
              role="note"
              placement="auto"
              trigger="click"
            >
              <template #trigger="{ props: triggerProps }">
                <BaseButton
                  class="item-info-btn"
                  variant="ghost"
                  size="icon-xs"
                  :aria-label="`查看指标说明：${script.name}`"
                  v-bind="triggerProps"
                >
                  <IconTablerInfoCircle aria-hidden="true" />
                </BaseButton>
              </template>
              <p class="modal-list-description__title">{{ script.name }}</p>
              <p class="modal-list-description">{{ script.description }}</p>
            </BasePopover>
            <span
              v-if="script.id === definitionId"
              class="alert-script-row__check"
              aria-hidden="true"
            >
              <IconTablerCheck />
            </span>
          </span>
        </li>
      </ul>
      <ModalListEmptyState
        v-else
        title="没有可用的警报脚本"
        :search-empty="false"
      />
    </template>
  </NavigatorDialog>
</template>

<script setup lang="ts">
  import '@vue-src/components/common/dialog/modal-list-item.css'
  import '@vue-src/components/settings/impl/settings-list.css'

  import { createAlertCatalog } from '@363045841yyt/klinechart-core/controllers'
  import BaseButton from '@vue-src/components/common/button/BaseButton.vue'
  import ModalListEmptyState from '@vue-src/components/common/dialog/ModalListEmptyState.vue'
  import NavigatorDialog from '@vue-src/components/common/navigation/NavigatorDialog.vue'
  import type {
    NavigatorGroup,
    NavigatorTarget,
  } from '@vue-src/components/common/navigation/types.js'
  import BasePopover from '@vue-src/components/common/overlay/BasePopover.vue'
  import type { AlertScriptSelection } from '@vue-src/composables/alerts/useAlertDraft.js'
  import { useNavigationService } from '@vue-src/features/navigation/index.js'
  import {
    IconCode as IconCodePage,
    IconCheck as IconTablerCheck,
    IconInfoCircle as IconTablerInfoCircle,
  } from '@vue-src/icons/index.js'
  import { coreSignalToVueRef } from '@vue-src/utils/signalBridge.js'
  import { computed } from 'vue'
  import {
    closeAlertScriptSelectorLayer,
    hasAlertScriptSelectorLayer,
  } from './impl/alertScriptSelectorNavigation.js'

  const props = defineProps<{
    /** 当前选中的脚本定义；只用于列表勾选。 */
    definitionId: string | null
    /** 打开时读取注册表目录，不另存副本。 */
    definitions: import('@363045841yyt/klinechart-core').DefinitionRegistry
  }>()

  const emit = defineEmits<{ select: [script: AlertScriptSelection] }>()

  const navigation = useNavigationService()
  const scripts = coreSignalToVueRef(createAlertCatalog(props.definitions))

  const layer = computed(() => {
    for (let index = navigation.layers.value.length - 1; index >= 0; index -= 1) {
      const current = navigation.layers.value[index]
      if (current?.kind === 'alertScriptSelector') return current
    }
    return undefined
  })
  const isOpen = computed(() => hasAlertScriptSelectorLayer(navigation.layers.value))
  const target = computed<NavigatorTarget | null>(() => {
    const current = layer.value
    return current && 'target' in current && current.target ? current.target : null
  })
  const groups = computed<readonly NavigatorGroup[]>(() => [
    {
      id: 'alert-scripts',
      label: '警报脚本',
      pages: [
        {
          id: 'scripts',
          label: '全部脚本',
          icon: IconCodePage,
          keywords: ['警报脚本', '脚本'],
          items: scripts.value.map((script) => ({
            id: script.id,
            label: script.label,
            keywords: [script.name, script.description].filter(
              (value): value is string => typeof value === 'string' && value.length > 0,
            ),
          })),
        },
      ],
    },
  ])

  /** 关闭脚本选择弹层及其所有历史目标层。 */
  function close(): void {
    closeAlertScriptSelectorLayer(navigation)
  }

  /** 返回上一层 Navigator 页面。 */
  function back(): void {
    if (target.value) navigation.pop()
  }

  /**
   * 选中脚本后只投递草稿需要的 id 与 label，并通过 History 关闭弹窗。
   *
   * @param script 目录项
   */
  function chooseScript(script: AlertScriptSelection): void {
    emit('select', { id: script.id, label: script.label })
    close()
  }

  /** Navigator 选择结果：命中条目直接选中脚本，否则压入目标页面。 */
  function selectTarget(next: NavigatorTarget): void {
    if (next.item) {
      const script = scripts.value.find((entry) => entry.id === next.item)
      if (script) {
        chooseScript(script)
        return
      }
    }
    if (isOpen.value) navigation.push({ kind: 'alertScriptSelector', target: next })
  }
</script>

<style>
  .alert-script-selector__list {
    display: grid;
    gap: var(--klc-space-4);
  }

  .alert-script-row {
    align-items: center;
    justify-content: flex-start;
    gap: var(--klc-space-8);
    padding-block: var(--klc-space-4);
  }

  .alert-script-row__main {
    display: flex;
    flex: 1 1 auto;
    min-inline-size: 0;
    padding: var(--klc-space-4) 0;
    border: 0;
    background: transparent;
    color: inherit;
    font: inherit;
    text-align: start;
    cursor: pointer;
  }

  .alert-script-row__main:focus-visible {
    border-radius: var(--klc-radius-sm);
    outline: 2px solid var(--klc-color-ui-focus);
    outline-offset: 2px;
  }

  .alert-script-row__name {
    overflow: hidden;
    color: var(--klc-color-ui-muted);
    font-size: var(--klc-text-11-font-size);
    line-height: var(--klc-text-12-line-height);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .alert-script-row__check {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    inline-size: var(--klc-space-24);
    block-size: var(--klc-space-24);
    color: var(--klc-color-ui-text);
  }

  .alert-script-selector[data-dialog-layout='compact'] .alert-script-row__main,
  .alert-script-selector[data-dialog-layout='compact'] .alert-script-row__check {
    min-block-size: var(--klc-density-touch, 44px);
  }
</style>
