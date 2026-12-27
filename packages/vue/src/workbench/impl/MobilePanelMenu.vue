<!-- 移动端顶部面板聚合菜单：仅列警报/自选股/对象树，Agent 由顶部独立按钮承载。 -->
<template>
  <button
    v-bind="menu.buttonProps.value"
    type="button"
    class="mobile-topbar-action"
    aria-label="面板"
    aria-haspopup="dialog"
  >
    <IconMenu2 :size="24" aria-hidden="true" />
  </button>
  <MenuSurface
    v-bind="menu.menuProps.value"
    label="面板"
    placement="bottom"
    semantics="dialog"
    :groups="groups"
    @select="onSelect"
  />
</template>

<script setup lang="ts">
  import '@vue-src/features/mobile-toolbar/impl/mobileTopbarAction.css'

  import MenuSurface from '@vue-src/components/common/menu/MenuSurface.vue'
  import { useMenuButton } from '@vue-src/components/common/menu/useMenuButton.js'
  import type { DropMenuGroup } from '@vue-src/components/common/menu/dropMenuTypes.js'
  import {
    activeSidePanelId,
    toggleSidePanel,
  } from '@vue-src/features/side-panel/impl/sidePanelNavigation.js'
  import type { SidePanelDefinition } from '@vue-src/features/side-panel/types.js'
  import { useOrProvideNavigationService } from '@vue-src/features/navigation/index.js'
  import { IconMenu2 } from '@vue-src/icons/index.js'
  import { computed } from 'vue'

  const props = defineProps<{
    panels: ReadonlyArray<SidePanelDefinition>
  }>()

  const navigation = useOrProvideNavigationService()
  const menu = useMenuButton(undefined, 'dialog')
  const activePanelId = computed(() => activeSidePanelId(navigation.layers.value))

  const groups = computed<DropMenuGroup[]>(() =>
    props.panels.length === 0
      ? []
      : [
          {
            id: 'panels',
            label: '面板',
            items: props.panels.map((panel) => ({
              id: panel.id,
              label: panel.label,
              icon: panel.icon,
              checked: panel.id === activePanelId.value,
              selection: 'radio' as const,
            })),
          },
        ],
  )

  /** 选择面板：走统一导航层的互斥切换规则，关闭由菜单自身负责。 */
  function onSelect(_groupId: string, panelId: string): void {
    toggleSidePanel(navigation, panelId)
  }
</script>
