<!-- 通用设置壳：唯一顶部导航、Navigator 与详情区，按布局模式切换双栏或两屏。 -->
<template>
  <BaseModal
    class="settings-dialog settings-scope"
    :open="isOpen"
    :aria-label="title"
    width="min(94vw, 960px)"
    body="list"
    :draggable="false"
    :presentation="layout === 'compact' ? 'fullscreen' : 'dialog'"
    :data-settings-layout="layout"
    @update:open="!$event && navigation.close()"
  >
    <div v-if="isOpen" class="settings-dialog__root">
      <header class="settings-dialog__header">
        <div class="settings-dialog__header-start">
          <BaseIconButton
            v-if="showBack"
            class="settings-dialog__back"
            :label="backLabel"
            @click="navigation.back()"
          >
            <IconArrowLeft aria-hidden="true" />
          </BaseIconButton>
        </div>
        <h2 class="settings-dialog__title">{{ headerTitle }}</h2>
        <div class="settings-dialog__header-end">
          <BaseIconButton class="settings-dialog__close" :label="closeLabel" @click="navigation.close()">
            <IconX aria-hidden="true" />
          </BaseIconButton>
        </div>
      </header>

      <div class="settings-dialog__layout">
        <SettingsNavigator
          ref="navigator"
          class="settings-dialog__navigator"
          :class="{ 'settings-dialog__pane--hidden': navigatorHidden }"
          :inert="navigatorHidden ? true : undefined"
          :aria-hidden="navigatorHidden ? 'true' : undefined"
          :groups="groups"
          :active-page-id="active?.id ?? null"
          :panel-id="panelId"
          :title="title"
          :search-placeholder="searchPlaceholder"
          :search-empty-label="searchEmptyLabel"
          @select="navigation.openDetail($event)"
        />
        <SettingsDetail
          v-if="active"
          :id="panelId"
          :key="active.id"
          ref="detail"
          class="settings-dialog__detail"
          :page="active"
        >
          <slot :page="active.id" />
          <template v-if="$slots['actions-start']" #actions="{ page }">
            <slot name="actions-start" :page="page" />
          </template>
        </SettingsDetail>
      </div>
    </div>
  </BaseModal>
</template>

<script setup lang="ts">
  import BaseIconButton from '@vue-src/components/common/button/BaseIconButton.vue'
  import BaseModal from '@vue-src/components/common/dialog/BaseModal.vue'
  import { IconArrowLeft, IconX } from '@vue-src/icons/index.js'
  import { computed, nextTick, useId, useTemplateRef, watch } from 'vue'
  import { injectSettingsNavigation } from '../navigation/impl/useSettingsNavigation.js'
  import type { SettingsGroup, SettingsPageDescriptor, SettingsPageId } from '../types.js'
  import './settings-dialog.css'
  import './settings-jump.css'
  import './settings-page.css'
  import SettingsDetail from './SettingsDetail.vue'
  import SettingsNavigator from './SettingsNavigator.vue'
  import { useSettingsLayout } from './settingsLayout.js'
  import { useSettingsJump } from './useSettingsJump.js'

  const props = defineProps<{
    groups: readonly SettingsGroup<SettingsPageId>[]
    defaultPage: SettingsPageId
    title: string
    backLabel: string
    closeLabel: string
    searchPlaceholder: string
    searchEmptyLabel: string
  }>()

  const navigation = injectSettingsNavigation()
  const layout = useSettingsLayout().mode
  const panelId = `settings-panel-${useId()}`
  const navigator = useTemplateRef<InstanceType<typeof SettingsNavigator>>('navigator')
  const detail = useTemplateRef<InstanceType<typeof SettingsDetail>>('detail')
  const route = computed(() => navigation.route.value)
  const isOpen = computed(() => route.value.kind !== 'closed')
  const pages = computed(() => props.groups.flatMap((group) => group.pages))

  /** 页面目录是设置目标的唯一解析来源；目标页缺失属于宿主接线错误。 */
  function findPage(page: SettingsPageId): SettingsPageDescriptor<SettingsPageId> {
    const descriptor = pages.value.find((entry) => entry.id === page)
    if (!descriptor) throw new Error(`Unknown settings page: ${page}`)
    return descriptor
  }

  // 宽屏 Navigator 根屏展示目录默认页；compact 根屏只显示 Navigator 本身。
  const active = computed<SettingsPageDescriptor<SettingsPageId> | undefined>(() => {
    const current = route.value
    if (current.kind === 'detail') return findPage(current.target.page)
    if (current.kind === 'navigator' && layout.value === 'wide') return findPage(props.defaultPage)
    return undefined
  })
  const showBack = computed(() => layout.value === 'compact' && route.value.kind === 'detail')
  const navigatorHidden = computed(
    () => layout.value === 'compact' && route.value.kind === 'detail',
  )
  const headerTitle = computed(() =>
    showBack.value && active.value ? active.value.label : props.title,
  )

  useSettingsJump({
    target: () => {
      const current = navigation.route.value
      return current.kind === 'detail' ? current.target : null
    },
  })

  // compact 切换屏幕时把焦点交给新屏幕的滚动视口或当前导航项，避免焦点停在 inert 区域。
  watch(
    () => [layout.value, route.value.kind] as const,
    ([nextLayout, nextKind], previous) => {
      if (!previous || nextLayout !== 'compact') return
      const [previousLayout, previousKind] = previous
      if (previousLayout === 'compact' && previousKind === nextKind) return
      void nextTick(() => {
        if (nextKind === 'detail') detail.value?.focus()
        else if (previousKind === 'detail') navigator.value?.focusActive()
      })
    },
  )
</script>
