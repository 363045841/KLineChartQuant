<!-- 移动端底部工具栏：只负责图标入口与菜单层开关，不承载展开面板布局。 -->
<template>
  <nav class="mobile-menu__dock" aria-label="图表菜单">
    <button
      v-for="item in DOCK_MENUS"
      :key="item.id"
      type="button"
      class="mobile-menu__dock-button"
      :aria-label="item.label"
      :aria-expanded="activeMenu === item.id"
      @click="toggleMenu(item.id)"
    >
      <component :is="item.icon" class="klc-icon--mono" :size="DOCK_ICON_SIZE" aria-hidden="true" />
    </button>
    <button
      type="button"
      class="mobile-menu__dock-button"
      aria-label="设置"
      @click="emit('settings')"
    >
      <IconDockSettings class="klc-icon--mono" :size="DOCK_ICON_SIZE" aria-hidden="true" />
    </button>
  </nav>
</template>

<script setup lang="ts">
  import { useOrProvideNavigationService } from '@vue-src/features/navigation/index.js'
  import {
    IconDockDrawings,
    IconDockIndicators,
    IconDockMore,
    IconDockSettings,
  } from '@vue-src/icons/index.js'
  import type { Component } from 'vue'
  import { computed } from 'vue'
  import type { MobileMenuId } from '../types.js'
  import { activeMobileMenuId } from './mobileMenuLayer.js'

  /** 移动端底栏图标统一尺寸。 */
  const DOCK_ICON_SIZE = 24

  interface DockMenuEntry {
    readonly id: MobileMenuId
    readonly label: string
    readonly icon: Component
  }

  const DOCK_MENUS: readonly DockMenuEntry[] = [
    { id: 'indicators', label: '指标', icon: IconDockIndicators },
    { id: 'drawings', label: '绘图', icon: IconDockDrawings },
    { id: 'more', label: '更多', icon: IconDockMore },
  ]

  const emit = defineEmits<{ settings: [] }>()

  const navigation = useOrProvideNavigationService()
  /** 当前展开菜单只从统一导航层栈派生。 */
  const activeMenu = computed(() => activeMobileMenuId(navigation.layers.value))

  /** 点同一入口收起；切到另一入口只替换顶层菜单层，避免历史堆积。 */
  function toggleMenu(menu: MobileMenuId): void {
    if (activeMenu.value === menu) {
      navigation.dismiss('mobileMenu')
      return
    }
    if (navigation.layers.value.some((layer) => layer.kind === 'mobileMenu')) {
      navigation.replace({ kind: 'mobileMenu', menu })
      return
    }
    navigation.push({ kind: 'mobileMenu', menu })
  }
</script>

<style scoped>
  .mobile-menu__dock {
    flex: none;
    display: flex;
    align-items: center;
    gap: var(--klc-space-4);
    box-sizing: border-box;
    min-block-size: calc(var(--klc-density-touch) + 2 * var(--klc-space-4));
    padding: var(--klc-space-4) var(--klc-space-8);
    border-block-start: 1px solid var(--klc-color-ui-border);
    background: var(--klc-color-ui-surround-background);
  }

  .mobile-menu__dock-button {
    flex: 1 1 0;
    display: grid;
    place-items: center;
    min-inline-size: 0;
    min-block-size: var(--klc-density-touch);
    padding: 0;
    border: 0;
    border-radius: var(--klc-radius-md);
    background: transparent;
    color: var(--klc-color-ui-muted);
    cursor: pointer;
  }

  .mobile-menu__dock-button:hover,
  .mobile-menu__dock-button:focus-visible {
    background: var(--klc-color-ui-hover);
    color: var(--klc-color-ui-text);
  }

  .mobile-menu__dock-button[aria-expanded='true'] {
    background: var(--klc-color-ui-selected);
    color: var(--klc-color-ui-text);
  }

  .mobile-menu__dock-button:focus-visible {
    outline: 2px solid var(--klc-color-ui-focus);
    outline-offset: -2px;
  }
</style>
