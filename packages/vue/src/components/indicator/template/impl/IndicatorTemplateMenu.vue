<!-- 指标模板菜单：工具栏独立入口，弹层分「指标」与「模板」两个页签。 -->
<template>
  <div class="indicator-template" :class="{ 'indicator-template--dialog-only': dialogOnly }">
    <template v-if="!dialogOnly">
    <ControlTrigger label="指标" @click="emit('toggleIndicator')">
      <IconTablerMathFunction class="indicator-template__icon" aria-hidden="true" />
      <span>指标</span>
    </ControlTrigger>
    <BaseTooltip content="指标模板" placement="bottom" :disabled="open">
      <button
        ref="trigger"
        type="button"
        class="control-button indicator-template__entry"
        aria-label="指标模板"
        aria-haspopup="dialog"
        :aria-expanded="open"
        :disabled="!controller"
        @click="toggle"
      >
        <IconBookmark aria-hidden="true" />
      </button>
    </BaseTooltip>
    </template>

    <BaseModal body="list"
      :open="open"
      title="指标模板"
      size="lg"
      @update:open="!$event && close()"
    >
      <template #tabs>
        <BaseTabs v-model="tab" :tabs="TEMPLATE_TABS" :panel-id="panelId" aria-label="指标模板页签" />
        <ModalSearchBar
          v-if="tab === INDICATOR_TEMPLATE_TABS.templates"
          v-model="searchQuery"
          :autofocus="false"
          placeholder="搜索模板名称..."
          aria-label="搜索模板"
        />
      </template>

      <div v-bind="panelAttrs" class="indicator-template__content">
        <div v-if="error" class="indicator-template__error modal-list-item" role="alert">{{ error }}</div>
        <div v-if="message" class="indicator-template__message modal-list-item" role="status">{{ message }}</div>

        <!-- 页签一：保存与打开入口、最近使用的模板。 -->
        <template v-if="tab === INDICATOR_TEMPLATE_TABS.indicators">
          <ModalScrollArea>
            <div
              class="indicator-template__list"
              @pointerover="onIndicatorPointerOver"
              @pointerleave="hideIndicatorHighlight"
              @focusin="onIndicatorFocusIn"
              @focusout="hideIndicatorHighlight"
            >
              <SlidingHighlight ref="indicatorHighlight" class="indicator-template__highlight" />
              <button
                type="button"
                class="indicator-template__row modal-list-row"
                @click="openSaveDialog"
              >
                <IconTablerDeviceFloppy aria-hidden="true" />
                <span>保存指标模板</span>
              </button>
              <button
                type="button"
                class="indicator-template__row modal-list-row"
                @click="setTab(INDICATOR_TEMPLATE_TABS.templates)"
              >
                <IconTablerFolderOpen aria-hidden="true" />
                <span>打开模板</span>
              </button>

              <div class="indicator-template__group-title modal-list-item">最近</div>
              <template v-if="recentTemplates.length > 0">
                <div
                  v-for="template in recentTemplates"
                  :key="template.id"
                  class="indicator-template__item modal-list-row"
                >
                  <button
                    type="button"
                    class="indicator-template__item-main"
                    :disabled="busy || !!template.unavailableReason"
                    @click="applyTemplate(template.id)"
                  >
                    <span class="indicator-template__item-name">{{ template.name }}</span>
                    <span class="indicator-template__item-chips">
                      <BaseChip
                        v-for="(label, index) in template.labels"
                        :key="`${template.id}-${index}`"
                      >
                        {{ label }}
                      </BaseChip>
                      <span
                        v-if="template.labels.length === 0"
                        class="indicator-template__item-empty"
                      >
                        {{ template.unavailableReason ?? '无指标' }}
                      </span>
                    </span>
                  </button>
                  <BaseTooltip content="删除" placement="bottom">
                    <BaseIconButton
                      class="indicator-template__item-action"
                      :label="`删除 ${template.name}`"
                      :disabled="busy"
                      @click="removeTemplate(template.id)"
                    >
                      <IconTablerTrash aria-hidden="true" />
                    </BaseIconButton>
                  </BaseTooltip>
                </div>
              </template>
              <BaseEmptyState v-else size="compact" class="modal-list-item">
                暂无最近使用的模板
              </BaseEmptyState>
            </div>
          </ModalScrollArea>
        </template>

        <!-- 页签二：搜索与完整模板列表。 -->
        <template v-else>
          <ModalScrollArea>
            <div
              class="indicator-template__list"
              @pointerover="onTemplatePointerOver"
              @pointerleave="hideTemplateHighlight"
              @focusin="onTemplateFocusIn"
              @focusout="hideTemplateHighlight"
            >
              <SlidingHighlight ref="templateHighlight" class="indicator-template__highlight" />
              <div
                v-for="template in visibleTemplates"
                :key="template.id"
                class="indicator-template__item modal-list-row"
              >
                <button
                  type="button"
                  class="indicator-template__item-main"
                  :disabled="busy || !!template.unavailableReason"
                  @click="applyTemplate(template.id)"
                >
                  <span class="indicator-template__item-name">{{ template.name }}</span>
                  <span class="indicator-template__item-chips">
                    <BaseChip
                      v-for="(label, index) in template.labels"
                      :key="`${template.id}-${index}`"
                    >
                      {{ label }}
                    </BaseChip>
                    <span v-if="template.labels.length === 0" class="indicator-template__item-empty">
                      {{ template.unavailableReason ?? '无指标' }}
                    </span>
                  </span>
                </button>
                <BaseTooltip content="重命名" placement="bottom">
                  <BaseIconButton
                    class="indicator-template__item-action"
                    :label="`重命名 ${template.name}`"
                    :disabled="busy || !!template.unavailableReason"
                    @click="startRename(template)"
                  >
                    <IconTablerPencil aria-hidden="true" />
                  </BaseIconButton>
                </BaseTooltip>
                <BaseTooltip content="删除" placement="bottom">
                  <BaseIconButton
                    class="indicator-template__item-action"
                    :label="`删除 ${template.name}`"
                    :disabled="busy"
                    @click="removeTemplate(template.id)"
                  >
                    <IconTablerTrash aria-hidden="true" />
                  </BaseIconButton>
                </BaseTooltip>
              </div>
              <BaseEmptyState v-if="visibleTemplates.length === 0" size="compact" class="modal-list-item">
                {{ searchQuery.trim() ? '未找到匹配的模板' : '暂无模板' }}
              </BaseEmptyState>
            </div>
          </ModalScrollArea>
        </template>
      </div>
    </BaseModal>

    <IndicatorTemplateNameDialog
      :show="saving"
      title="保存指标模板"
      :initial-name="''"
      :indicators="currentIndicators"
      :busy="busy"
      :error="error"
      @close="closeSave"
      @submit="submitSave"
    />
    <IndicatorTemplateNameDialog
      :show="renaming !== null"
      title="重命名模板"
      :initial-name="renaming?.name ?? ''"
      :indicators="null"
      :busy="busy"
      :error="error"
      @close="closeRename"
      @submit="submitRename"
    />
  </div>
</template>

<script setup lang="ts">
  import { useTabPanel } from '@vue-src/components/common/tabs/useTabPanel.js'
  import '@vue-src/components/common/menu/control-button.css'
  import '@vue-src/components/common/dialog/modal-list.css'

  import type { IndicatorTemplateSummary } from '@363045841yyt/klinechart-core/controllers'
  import BaseChip from '@vue-src/components/common/BaseChip.vue'
  import BaseIconButton from '@vue-src/components/common/button/BaseIconButton.vue'
  import BaseModal from '@vue-src/components/common/dialog/BaseModal.vue'
  import ModalScrollArea from '@vue-src/components/common/dialog/ModalScrollArea.vue'
  import ModalSearchBar from '@vue-src/components/common/dialog/ModalSearchBar.vue'
  import BaseEmptyState from '@vue-src/components/common/feedback/BaseEmptyState.vue'
  import ControlTrigger from '@vue-src/components/common/menu/ControlTrigger.vue'
  import BaseTooltip from '@vue-src/components/common/overlay/BaseTooltip.vue'
  import SlidingHighlight from '@vue-src/components/common/SlidingHighlight.vue'
  import BaseTabs from '@vue-src/components/common/tabs/BaseTabs.vue'
  import {
    INDICATOR_TEMPLATE_TABS,
    type IndicatorTemplatesController,
    type IndicatorTemplateTab,
    useIndicatorTemplates,
  } from '@vue-src/composables/indicator/useIndicatorTemplates.js'
  import { useSlidingHighlight } from '@vue-src/composables/ui/useSlidingHighlight.js'
  import {
    IconBookmark,
    IconDeviceFloppy as IconTablerDeviceFloppy,
    IconFolderOpen as IconTablerFolderOpen,
    IconMathFunction as IconTablerMathFunction,
    IconPencil as IconTablerPencil,
    IconTrash as IconTablerTrash,
  } from '@vue-src/icons/index.js'
  import { computed, onBeforeUnmount, ref, watch } from 'vue'
  import IndicatorTemplateNameDialog from './IndicatorTemplateNameDialog.vue'

  const props = defineProps<{
    controller?: IndicatorTemplatesController | null
    /** 仅渲染模板弹层，供移动端顶部菜单等外部入口复用同一份弹层与状态。 */
    dialogOnly?: boolean
  }>()
  const emit = defineEmits<{ toggleIndicator: [] }>()

  /** 弹层页签顺序；统一交给 BaseTabs 渲染。 */
  const TEMPLATE_TABS: ReadonlyArray<{ id: IndicatorTemplateTab; label: string }> = [
    { id: INDICATOR_TEMPLATE_TABS.indicators, label: '指标' },
    { id: INDICATOR_TEMPLATE_TABS.templates, label: '模板' },
  ]

  const controller = computed(() => props.controller ?? null)
  const {
    tab,
    searchQuery,
    busy,
    error,
    message,
    saving,
    currentIndicators,
    visibleTemplates,
    recentTemplates,
    refresh,
    save,
    apply,
    remove,
    rename,
    openSave,
    closeSave,
    setTab,
  } = useIndicatorTemplates(controller)
  const { panelId, panelAttrs } = useTabPanel(() => tab.value)

  const open = ref(false)
  const trigger = ref<HTMLButtonElement | null>(null)
  /** 重命名目标；null 表示对话框关闭。 */
  const renaming = ref<IndicatorTemplateSummary | null>(null)

  // 两个页签各自一块高亮；页签互斥挂载，互不影响。
  const indicatorHighlight = ref<InstanceType<typeof SlidingHighlight> | null>(null)
  const templateHighlight = ref<InstanceType<typeof SlidingHighlight> | null>(null)
  const {
    onPointerOver: onIndicatorPointerOver,
    onFocusIn: onIndicatorFocusIn,
    hide: hideIndicatorHighlight,
  } = useSlidingHighlight(indicatorHighlight, (target) =>
    target.closest<HTMLElement>('.indicator-template__row, .indicator-template__item'),
  )
  const {
    onPointerOver: onTemplatePointerOver,
    onFocusIn: onTemplateFocusIn,
    hide: hideTemplateHighlight,
  } = useSlidingHighlight(templateHighlight, (target) =>
    target.closest<HTMLElement>('.indicator-template__item'),
  )

  // 删除或另存会让当前行消失，指针没移动时高亮块会停在旧位置，这里主动收起。
  watch(recentTemplates, () => hideIndicatorHighlight())
  watch(visibleTemplates, () => hideTemplateHighlight())

  /** 打开弹层并刷新当前模板与指标。 */
  function openMenu(): void {
    open.value = true
    void refresh()
  }

  /** 打开或关闭弹层；打开时读取真实归档。 */
  function toggle(): void {
    if (open.value) {
      close()
      return
    }
    openMenu()
  }

  /** 关闭弹层，复位页签与搜索词，并把焦点还给触发按钮。 */
  function close(): void {
    open.value = false
    closeSave()
    closeRename()
    setTab(INDICATOR_TEMPLATE_TABS.indicators)
    searchQuery.value = ''
    trigger.value?.focus()
  }

  /** 打开保存对话框；先收起主弹层，避免两层模态叠加。 */
  function openSaveDialog(): void {
    open.value = false
    openSave()
  }

  /** 提交保存；成功后关闭对话框并刷新列表。 */
  async function submitSave(
    name: string,
    indicatorIds: ReadonlyArray<string> | null,
  ): Promise<void> {
    const done = indicatorIds === null ? await save(name) : await save(name, indicatorIds)
    if (!done) return
    closeSave()
    await refresh()
  }

  /** 应用模板并保持弹层打开，让用户看到结果提示。 */
  async function applyTemplate(id: string): Promise<void> {
    await apply(id)
  }

  /** 删除模板；失败文案由组合式函数写入。 */
  async function removeTemplate(id: string): Promise<void> {
    await remove(id)
  }

  /** 打开重命名对话框。 */
  function startRename(template: IndicatorTemplateSummary): void {
    renaming.value = template
  }

  /** 关闭重命名对话框。 */
  function closeRename(): void {
    renaming.value = null
  }

  /** 提交改名；成功后关闭对话框。 */
  async function submitRename(name: string): Promise<void> {
    const target = renaming.value
    if (!target) return
    if (await rename(target.id, name)) closeRename()
  }

  onBeforeUnmount(() => {
    closeSave()
    closeRename()
  })

  defineExpose({ toggle, close, open: openMenu })
</script>


<style scoped>
  .indicator-template {
    display: flex;
    align-items: center;
    gap: var(--klc-space-4, 4px);
  }

  .indicator-template--dialog-only {
    display: contents;
  }

  .indicator-template__icon {
    width: 16px;
    height: 16px;
  }

  /* 模板入口只保留图标，外观与自选股等工具栏图标按钮一致。 */
  .indicator-template__entry {
    width: 30px;
    min-width: 30px;
    height: 30px;
    padding: 0;
    border-radius: 4px;
    color: var(--klc-color-ui-muted);
  }

  .indicator-template__entry:hover:not(:disabled),
  .indicator-template__entry[aria-expanded='true']:not(:disabled) {
    background: var(--klc-color-ui-hover);
    color: var(--klc-color-ui-text);
  }

  .indicator-template__entry svg {
    width: 18px;
    height: 18px;
  }

  .indicator-template__content {
    display: flex;
    flex-direction: column;
    /* 内容区自身提供高度，避免没有最近记录时弹窗塌成两行。 */
    height: min(320px, calc(75dvh - 88px));
    min-height: 0;
  }

  .indicator-template__error,
  .indicator-template__message {
    margin: 0;
    padding-block: var(--klc-space-8, 8px);
    font-size: var(--klc-text-12-font-size, 12px);
  }

  .indicator-template__error {
    color: var(--klc-color-danger, #e04a4a);
  }

  .indicator-template__message {
    color: var(--klc-color-ui-text-secondary);
  }

  /* 横向留白由 .modal-list-row 统一提供，行只负责纵向节奏与自身排版。 */
  .indicator-template__list {
    /* 滑动高亮的定位上下文；列表在滚动内容内，块随行一起滚动。 */
    position: relative;
  }

  /* 通栏行上下紧邻，高亮块保持直角贴边。 */
  .indicator-template__highlight {
    --sliding-highlight-radius: 0;
  }

  .indicator-template__row {
    /* 文字压在滑动高亮块之上；悬停底色由块统一提供。 */
    position: relative;
    z-index: 1;
    gap: var(--klc-space-8, 8px);
    width: 100%;
    padding-block: var(--klc-space-8, 8px);
    border: 0;
    background: none;
    color: var(--klc-color-ui-text);
    font-size: var(--klc-text-12-font-size, 12px);
    text-align: left;
    cursor: pointer;
  }

  .indicator-template__row svg {
    width: 16px;
    height: 16px;
  }

  .indicator-template__group-title {
    padding-block: var(--klc-space-8, 8px);
    font-size: var(--klc-text-12-font-size, 12px);
    color: var(--klc-color-ui-text-secondary);
  }

  .indicator-template__item {
    position: relative;
    z-index: 1;
    gap: var(--klc-space-4, 4px);
  }

  .indicator-template__item-main {
    display: flex;
    flex: 1;
    min-width: 0;
    flex-flow: row nowrap;
    align-items: center;
    gap: var(--klc-space-8, 8px);
    padding: var(--klc-space-8, 8px) 0;
    border: 0;
    background: none;
    color: var(--klc-color-ui-text);
    text-align: left;
    cursor: pointer;
  }

  .indicator-template__item-name {
    flex: 0 1 auto;
    min-width: 0;
    overflow: hidden;
    font-size: var(--klc-text-12-font-size, 12px);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .indicator-template__item-chips {
    display: flex;
    flex: 1 1 auto;
    flex-wrap: wrap;
    gap: var(--klc-space-4, 4px);
    min-width: 0;
  }

  .indicator-template__item-empty {
    color: var(--klc-color-ui-muted);
    font-size: var(--klc-text-12-font-size, 12px);
  }

  /* 行内操作默认隐藏，悬停或聚焦时露出；按钮外观由 BaseIconButton 提供。 */
  .indicator-template__item-action {
    opacity: 0;
  }

  .indicator-template__item:hover .indicator-template__item-action,
  .indicator-template__item-action:focus-visible {
    opacity: 1;
  }

</style>
