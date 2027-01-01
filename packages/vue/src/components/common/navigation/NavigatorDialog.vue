<!-- 唯一公共导航弹窗：统一 BaseModal 头部、compact 全屏、两栏/两屏与焦点管理，不再提供其他弹窗壳。 -->
<template>
  <BaseModal
    v-bind="$attrs"
    class="navigator-dialog"
    :open="open"
    :aria-label="title"
    size="2xl"
    body="list"
    initial-focus="container"
    :draggable="false"
    :presentation="layout === 'compact' ? 'fullscreen' : 'dialog'"
    :data-dialog-layout="layout"
    @update:open="!$event && emit('close')"
  >
    <div v-if="open" class="navigator-dialog__root">
      <header class="navigator-dialog__header">
        <div class="navigator-dialog__header-start">
          <BaseButton
            v-if="showBack"
            class="navigator-dialog__back"
            variant="ghost"
            size="icon-xs"
            :aria-label="backLabel"
            @click="emit('back')"
          >
            <IconArrowLeft aria-hidden="true" />
          </BaseButton>
        </div>
        <h2 class="navigator-dialog__title">{{ headerTitle }}</h2>
        <div class="navigator-dialog__header-end">
          <BaseButton
            class="navigator-dialog__close"
            variant="ghost"
            size="icon-xs"
            :aria-label="closeLabel"
            @click="emit('close')"
          >
            <IconX aria-hidden="true" />
          </BaseButton>
        </div>
      </header>

      <div class="navigator-dialog__layout">
        <NavigatorPanel
          ref="navigator"
          class="navigator-dialog__navigator"
          :class="{ 'navigator-dialog__pane--hidden': navigatorHidden }"
          :inert="navigatorHidden ? true : undefined"
          :aria-hidden="navigatorHidden ? 'true' : undefined"
          :groups="groups"
          :active-page-id="active?.id ?? null"
          :panel-id="panelId"
          :title="title"
          :search-placeholder="searchPlaceholder"
          :search-empty-label="searchEmptyLabel"
          :search-query="searchQuery"
          @update:search-query="emit('update:searchQuery', $event)"
          @select="emit('select', $event)"
        />
        <NavigatorDetail
          v-if="active"
          :id="panelId"
          :key="active.id"
          ref="detail"
          class="navigator-dialog__detail"
          :label="active.label"
        >
          <slot name="detail" :page="active" :item="activeItem" />
          <template v-if="$slots['footer-start']" #actions-start>
            <slot name="footer-start" />
          </template>
          <template v-if="$slots['footer-end']" #actions-end>
            <slot name="footer-end" />
          </template>
        </NavigatorDetail>
      </div>
    </div>
  </BaseModal>
</template>

<script setup lang="ts">
  import BaseButton from '@vue-src/components/common/button/BaseButton.vue'
  import BaseModal from '@vue-src/components/common/dialog/BaseModal.vue'
  import { useOrProvideLayoutMode } from '@vue-src/features/layout/index.js'
  import { IconArrowLeft, IconX } from '@vue-src/icons/index.js'
  import { computed, nextTick, useId, useTemplateRef, watch } from 'vue'
  import NavigatorDetail from './NavigatorDetail.vue'
  import NavigatorPanel from './NavigatorPanel.vue'
  import type { NavigatorGroup, NavigatorPageDescriptor, NavigatorTarget } from './types.js'

  defineOptions({ inheritAttrs: false })

  const props = withDefaults(
    defineProps<{
      open: boolean
      groups: readonly NavigatorGroup[]
      target?: NavigatorTarget | null
      defaultPage: string
      title: string
      backLabel: string
      closeLabel: string
      searchPlaceholder: string
      searchEmptyLabel: string
      /** 外部搜索模型；省略时由 NavigatorPanel 自己维护查询。 */
      searchQuery?: string
      detailHeaderTitle?: (page: NavigatorPageDescriptor) => string
    }>(),
    {
      target: null,
      searchQuery: undefined,
      detailHeaderTitle: undefined,
    },
  )
  const emit = defineEmits<{
    close: []
    back: []
    select: [target: NavigatorTarget]
    'update:searchQuery': [value: string]
  }>()

  const { mode: layout } = useOrProvideLayoutMode()
  const panelId = `navigator-panel-${useId()}`
  const navigator = useTemplateRef<InstanceType<typeof NavigatorPanel>>('navigator')
  const detail = useTemplateRef<InstanceType<typeof NavigatorDetail>>('detail')

  const pages = computed(() => props.groups.flatMap((group) => group.pages))

  /** 页面目标是当前目录唯一解析来源；缺失页面属于宿主接线错误。 */
  function findPage(page: string): NavigatorPageDescriptor {
    const descriptor = pages.value.find((entry) => entry.id === page)
    if (!descriptor) throw new Error(`Unknown navigator page: ${page}`)
    return descriptor
  }

  // 宽屏根层展示默认页；compact 根层只展示 Navigator 自身。
  const active = computed(() => {
    if (!props.open || pages.value.length === 0) return undefined
    if (props.target) return findPage(props.target.page)
    if (layout.value === 'wide') return findPage(props.defaultPage)
    return undefined
  })
  const showBack = computed(
    () => layout.value === 'compact' && props.target != null && props.backLabel.length > 0,
  )
  const navigatorHidden = computed(() => layout.value === 'compact' && props.target != null)
  const headerTitle = computed(() =>
    showBack.value && active.value && props.detailHeaderTitle
      ? props.detailHeaderTitle(active.value)
      : props.title,
  )
  const activeItem = computed(() =>
    props.target && active.value && props.target.page === active.value.id
      ? props.target.item
      : undefined,
  )

  // compact 切换页面时把焦点交给新页面内容区或当前导航项，避免焦点停在 inert 区域。
  watch(
    () => [layout.value, props.target?.page ?? null] as const,
    ([nextLayout, nextPage], previous) => {
      if (!previous || nextLayout !== 'compact') return
      const [previousLayout, previousPage] = previous
      if (previousLayout === 'compact' && previousPage === nextPage) return
      void nextTick(() => {
        if (nextPage !== null) detail.value?.focus()
        else if (previousPage !== null) navigator.value?.focusActive()
      })
    },
  )
</script>

<style>
  .navigator-dialog {
    --search-field-border-color: transparent;
    --search-field-focus-border-color: transparent;
    --navigator-gutter: var(--klc-space-8);
    --navigator-item-inline-inset: var(--klc-space-12);
    --navigator-item-block-size: var(--klc-density-default);
    --navigator-item-font-size: var(--klc-text-12-font-size);
    --navigator-item-line-height: var(--klc-text-12-line-height);
    --navigator-detail-footer-padding-block-end: var(--klc-space-8);

    block-size: var(--navigator-dialog-block-size, 80dvh);
  }

  .navigator-dialog[data-dialog-layout='compact'] {
    --base-modal-content-inset: var(--klc-space-12);
    --search-field-height: calc(var(--klc-space-40) + var(--klc-space-4));
    --navigator-gutter: var(--klc-space-12);
    --navigator-item-block-size: calc(var(--klc-space-40) + var(--klc-space-4));
    --navigator-item-font-size: var(--klc-text-14-font-size);
    --navigator-item-line-height: var(--klc-text-14-line-height);
    --navigator-detail-footer-padding-block-end: var(--klc-space-12);

    block-size: 100dvh;
  }

  .navigator-dialog__root {
    box-sizing: border-box;
    display: flex;
    flex: 1;
    flex-direction: column;
    min-block-size: 0;
    min-inline-size: 0;
  }

  .navigator-dialog__header {
    --navigator-dialog-header-action-size: var(--klc-space-24);

    box-sizing: border-box;
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, auto) minmax(0, 1fr);
    align-items: center;
    gap: var(--klc-space-12);
    min-block-size: calc(var(--klc-density-default) + 2 * var(--klc-space-4));
    padding: var(--klc-space-8);
    border-block-end: 1px solid var(--klc-color-ui-border);
    flex-shrink: 0;
  }

  .navigator-dialog__header-start {
    display: flex;
    align-items: center;
    justify-self: start;
    min-inline-size: 0;
  }

  .navigator-dialog__header-end {
    display: flex;
    align-items: center;
    justify-self: end;
    min-inline-size: 0;
  }

  .navigator-dialog__title {
    margin: 0;
    color: var(--klc-color-ui-muted);
    font-size: var(--klc-text-label-13-font-size);
    line-height: var(--klc-text-label-16-line-height);
    letter-spacing: var(--klc-text-label-16-letter-spacing);
    text-align: center;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .navigator-dialog__header .navigator-dialog__back,
  .navigator-dialog__header .navigator-dialog__close {
    width: var(--navigator-dialog-header-action-size);
    height: var(--navigator-dialog-header-action-size);
  }

  .navigator-dialog__header .navigator-dialog__back svg.klc-icon,
  .navigator-dialog__header .navigator-dialog__close svg.klc-icon {
    width: var(--klc-space-16);
    height: var(--klc-space-16);
  }

  .navigator-dialog__layout {
    display: grid;
    grid-template-columns: var(--navigator-dialog-nav-inline-size, calc(var(--klc-space-160) + var(--klc-space-40) + var(--klc-space-4))) minmax(0, 1fr);
    grid-template-rows: minmax(0, 1fr);
    flex: 1;
    min-inline-size: 0;
    min-block-size: 0;
  }

  .navigator-dialog__navigator,
  .navigator-dialog__detail {
    min-inline-size: 0;
    min-block-size: 0;
  }

  .navigator-dialog__pane--hidden {
    visibility: hidden;
    pointer-events: none;
  }

  .navigator-dialog[data-dialog-layout='compact'] .navigator-dialog__header {
    --navigator-dialog-header-action-size: calc(var(--klc-space-40) + var(--klc-space-4));

    padding: var(--klc-space-4) var(--klc-space-8);
    min-block-size: calc(var(--klc-space-40) + var(--klc-space-4));
  }

  .navigator-dialog[data-dialog-layout='compact'] .navigator-dialog__title {
    color: var(--klc-color-ui-text);
    font-size: var(--klc-text-16-font-size);
    line-height: var(--klc-text-16-line-height);
    font-weight: var(--klc-font-weight-brand);
  }

  .navigator-dialog[data-dialog-layout='compact'] .navigator-dialog__layout {
    grid-template-columns: minmax(0, 1fr);
  }

  .navigator-dialog[data-dialog-layout='compact'] .navigator-dialog__navigator,
  .navigator-dialog[data-dialog-layout='compact'] .navigator-dialog__detail {
    grid-area: 1 / 1;
    min-inline-size: 0;
    min-block-size: 0;
  }

  .navigator-dialog[data-dialog-layout='compact'] .navigator-dialog__navigator {
    border-inline-end: 0;
  }
</style>
