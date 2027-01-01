<!-- 指标模板菜单：统一 Navigator 弹窗，内容使用公共设置列表与页面间距契约。 -->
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

    <NavigatorDialog
      class="indicator-template-dialog"
      :open="open"
      :groups="groups"
      :target="target"
      default-page="indicators"
      title="指标模板"
      back-label="返回"
      close-label="关闭"
      search-placeholder="搜索指标模板..."
      search-empty-label="未找到匹配的模板"
      @select="selectTarget"
      @back="back"
      @close="close"
    >
      <template #detail="{ page }">
        <div class="settings-list">
          <p v-if="error" class="settings-form-error" role="alert">{{ error }}</p>
          <p v-if="message" class="settings-hint" role="status">{{ message }}</p>

          <template v-if="page.id === INDICATOR_TEMPLATE_PAGES.indicators">
            <section class="settings-group">
              <div class="settings-list__items indicator-template__actions">
                <button
                  type="button"
                  class="indicator-template__row settings-list__row"
                  @click="openSaveDialog"
                >
                  <IconTablerDeviceFloppy aria-hidden="true" />
                  <span>保存指标模板</span>
                </button>
                <button
                  type="button"
                  class="indicator-template__row settings-list__row"
                  @click="openTemplatesPage"
                >
                  <IconTablerFolderOpen aria-hidden="true" />
                  <span>打开模板</span>
                </button>
              </div>
            </section>

            <section class="settings-group">
              <h3 class="settings-group-title">最近</h3>
              <div
                v-if="recentTemplates.length > 0"
                class="settings-list__items indicator-template__items"
              >
                <div
                  v-for="template in recentTemplates"
                  :key="template.id"
                  class="indicator-template__item settings-list__row"
                >
                  <button
                    type="button"
                    class="indicator-template__item-main"
                    :disabled="busy || !!template.unavailableReason"
                    @click="applyTemplate(template.id)"
                  >
                    <span class="settings-list__title">{{ template.name }}</span>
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
                  <span class="settings-list__actions">
                    <BaseTooltip content="删除" placement="bottom">
                      <BaseButton
                        class="indicator-template__item-action"
                        variant="destructive"
                        size="icon-xs"
                        :aria-label="`删除 ${template.name}`"
                        :disabled="busy"
                        @click="removeTemplate(template.id)"
                      >
                        <IconTablerTrash aria-hidden="true" />
                      </BaseButton>
                    </BaseTooltip>
                  </span>
                </div>
              </div>
              <BaseEmptyState v-else size="compact">
                暂无最近使用的模板
              </BaseEmptyState>
            </section>
          </template>

          <template v-else>
            <div
              v-if="templates.length > 0"
              class="settings-list__items indicator-template__items"
            >
              <div
                v-for="template in templates"
                :key="template.id"
                class="indicator-template__item settings-list__row"
              >
                <button
                  type="button"
                  class="indicator-template__item-main"
                  :disabled="busy || !!template.unavailableReason"
                  @click="applyTemplate(template.id)"
                >
                  <span class="settings-list__title">{{ template.name }}</span>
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
                <span class="settings-list__actions">
                  <BaseTooltip content="重命名" placement="bottom">
                    <BaseButton
                      class="indicator-template__item-action"
                      variant="ghost"
                      size="icon-xs"
                      :aria-label="`重命名 ${template.name}`"
                      :disabled="busy || !!template.unavailableReason"
                      @click="startRename(template)"
                    >
                      <IconTablerPencil aria-hidden="true" />
                    </BaseButton>
                  </BaseTooltip>
                  <BaseTooltip content="删除" placement="bottom">
                    <BaseButton
                      class="indicator-template__item-action"
                      variant="destructive"
                      size="icon-xs"
                      :aria-label="`删除 ${template.name}`"
                      :disabled="busy"
                      @click="removeTemplate(template.id)"
                    >
                      <IconTablerTrash aria-hidden="true" />
                    </BaseButton>
                  </BaseTooltip>
                </span>
              </div>
            </div>
            <BaseEmptyState v-else size="compact">暂无模板</BaseEmptyState>
          </template>
        </div>
      </template>
    </NavigatorDialog>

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
  import '@vue-src/components/common/menu/control-button.css'
  import '@vue-src/components/settings/impl/settings-list.css'

  import type { IndicatorTemplateSummary } from '@363045841yyt/klinechart-core/controllers'
  import BaseChip from '@vue-src/components/common/BaseChip.vue'
  import BaseButton from '@vue-src/components/common/button/BaseButton.vue'
  import BaseEmptyState from '@vue-src/components/common/feedback/BaseEmptyState.vue'
  import ControlTrigger from '@vue-src/components/common/menu/ControlTrigger.vue'
  import NavigatorDialog from '@vue-src/components/common/navigation/NavigatorDialog.vue'
  import type {
    NavigatorGroup,
    NavigatorTarget,
  } from '@vue-src/components/common/navigation/types.js'
  import BaseTooltip from '@vue-src/components/common/overlay/BaseTooltip.vue'
  import {
    INDICATOR_TEMPLATE_PAGES,
    type IndicatorTemplatesController,
    useIndicatorTemplates,
  } from '@vue-src/composables/indicator/useIndicatorTemplates.js'
  import { useOrProvideNavigationService } from '@vue-src/features/navigation/index.js'
  import {
    IconBookmark,
    IconDeviceFloppy as IconTablerDeviceFloppy,
    IconFolderOpen as IconTablerFolderOpen,
    IconMathFunction as IconTablerMathFunction,
    IconPencil as IconTablerPencil,
    IconTrash as IconTablerTrash,
  } from '@vue-src/icons/index.js'
  import { computed, onBeforeUnmount, ref, useId, watch } from 'vue'
  import IndicatorTemplateNameDialog from './IndicatorTemplateNameDialog.vue'

  const props = defineProps<{
    controller?: IndicatorTemplatesController | null
    /** 仅渲染模板弹层，供移动端顶部菜单等外部入口复用同一份弹层与状态。 */
    dialogOnly?: boolean
  }>()
  const emit = defineEmits<{ toggleIndicator: [] }>()

  const controller = computed(() => props.controller ?? null)
  const {
    busy,
    error,
    message,
    saving,
    currentIndicators,
    templates,
    recentTemplates,
    refresh,
    save,
    apply,
    remove,
    rename,
    openSave,
    closeSave,
  } = useIndicatorTemplates(controller)

  const navigation = useOrProvideNavigationService()
  const owner = useId()
  const layer = computed(() => {
    for (let index = navigation.layers.value.length - 1; index >= 0; index -= 1) {
      const current = navigation.layers.value[index]
      if (current?.kind === 'indicatorTemplate' && current.owner === owner) return current
    }
    return undefined
  })
  /** 当前组件是否拥有打开的指标模板层。 */
  const open = computed(() => layer.value !== undefined)
  const target = computed<NavigatorTarget | null>(() => layer.value?.target ?? null)
  const groups = computed<readonly NavigatorGroup[]>(() => [
    {
      id: 'indicator-template',
      label: '指标模板',
      pages: [
        {
          id: INDICATOR_TEMPLATE_PAGES.indicators,
          label: '指标',
          icon: IconTablerMathFunction,
          keywords: ['指标', '当前指标'],
          items: currentIndicators.value.map((item) => ({
            id: item.id,
            label: item.label,
            keywords: [item.label],
          })),
        },
        {
          id: INDICATOR_TEMPLATE_PAGES.templates,
          label: '模板',
          icon: IconBookmark,
          keywords: ['模板', 'indicator template'],
          items: templates.value.map((template) => ({
            id: template.id,
            label: template.name,
            keywords: template.labels,
          })),
        },
      ],
    },
  ])
  const trigger = ref<HTMLButtonElement | null>(null)
  /** 重命名目标；null 表示对话框关闭。 */
  const renaming = ref<IndicatorTemplateSummary | null>(null)

  /** 打开指标模板层并刷新当前指标与模板。 */
  function openMenu(): void {
    if (open.value) return
    const next = { kind: 'indicatorTemplate', owner } as const
    if (navigation.layers.value.at(-1)?.kind === 'mobileMenu') navigation.replace(next)
    else navigation.push(next)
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

  /** 关闭指标模板层并回到触发按钮。 */
  function close(): void {
    if (!open.value) return
    navigation.dismiss('indicatorTemplate')
    trigger.value?.focus()
  }

  /** 返回上一层 Navigator 页面。 */
  function back(): void {
    if (target.value) navigation.pop()
  }

  /** 压入 Navigator 目标页面/条目。 */
  function selectTarget(next: NavigatorTarget): void {
    if (open.value) navigation.push({ kind: 'indicatorTemplate', owner, target: next })
  }

  /** 从指标页跳到模板页。 */
  function openTemplatesPage(): void {
    selectTarget({ page: INDICATOR_TEMPLATE_PAGES.templates })
  }

  /** 打开保存对话框并用保存模态替换模板层。 */
  function openSaveDialog(): void {
    openSave()
    if (open.value) navigation.dismiss('indicatorTemplate')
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
    const current = renaming.value
    if (!current) return
    if (await rename(current.id, name)) closeRename()
  }

  // 历史返回或关闭层时清理弹窗内模态状态；保存模态已接管时不清理保存对话框。
  watch(open, (value, previous) => {
    if (value || !previous) return
    if (!saving.value) closeSave()
    closeRename()
  })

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

  .indicator-template__actions {
    display: grid;
    gap: var(--settings-stack-gap);
  }

  .indicator-template__row {
    justify-content: flex-start;
    gap: var(--klc-space-8);
    width: 100%;
    padding-block: var(--klc-space-4);
    border: 0;
    border-radius: var(--klc-radius-sm);
    background: none;
    color: var(--klc-color-ui-text);
    font: inherit;
    font-size: var(--klc-text-12-font-size);
    text-align: left;
    cursor: pointer;
  }

  .indicator-template__row:hover:not(:disabled),
  .indicator-template__row:focus-visible {
    background: var(--klc-color-ui-hover);
  }

  .indicator-template__row:focus-visible {
    outline: 2px solid var(--klc-color-ui-focus);
    outline-offset: -2px;
  }

  .indicator-template__row svg {
    width: 16px;
    height: 16px;
  }

  .indicator-template__items {
    display: grid;
    gap: var(--klc-space-4);
  }

  .indicator-template__item {
    position: relative;
    gap: var(--klc-space-4);
  }

  .indicator-template__item-main {
    display: flex;
    flex: 1 1 auto;
    min-width: 0;
    flex-flow: row nowrap;
    align-items: center;
    gap: var(--klc-space-8);
    padding: var(--klc-space-4) 0;
    border: 0;
    background: none;
    color: var(--klc-color-ui-text);
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  .indicator-template__item-main:focus-visible {
    border-radius: var(--klc-radius-sm);
    outline: 2px solid var(--klc-color-ui-focus);
    outline-offset: 2px;
  }

  .indicator-template__item-chips {
    display: flex;
    flex: 1 1 auto;
    flex-wrap: wrap;
    gap: var(--klc-space-4);
    min-width: 0;
  }

  .indicator-template__item-empty {
    color: var(--klc-color-ui-muted);
    font-size: var(--klc-text-12-font-size);
  }

  .indicator-template__item-action {
    opacity: 0;
  }

  .indicator-template__item:hover .indicator-template__item-action,
  .indicator-template__item-action:focus-visible {
    opacity: 1;
  }
</style>
