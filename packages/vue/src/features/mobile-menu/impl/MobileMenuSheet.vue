<!-- 移动端底部菜单展开面板：复用 ModalSheet 的底部表面、高度链与滚动区契约。 -->
<template>
  <ModalSheet
    :open="activeMenu !== null"
    :label="activeContent?.label ?? '菜单'"
    @update:open="!$event && closeMenu()"
  >
    <template v-if="activeContent">
      <section
        v-for="group in activeContent.groups"
        :key="group.id"
        class="navigator-group"
      >
        <h3 class="navigator-group__title">{{ group.label }}</h3>
        <button
          v-for="item in group.items"
          :key="item.id"
          type="button"
          class="navigator-item"
          :disabled="item.disabled"
          :aria-pressed="item.selected ? 'true' : undefined"
          @click="selectItem(item)"
        >
          <component
            :is="item.icon"
            class="navigator-item__icon klc-icon--mono"
            aria-hidden="true"
          />
          <span class="navigator-item__label">{{ item.label }}</span>
          <span v-if="item.value" class="navigator-item__value">{{ item.value }}</span>
          <IconCheck
            v-if="item.selected"
            class="navigator-item__check klc-icon--mono"
            aria-hidden="true"
          />
        </button>
      </section>
    </template>
  </ModalSheet>
</template>

<script setup lang="ts">
  import ModalSheet from '@vue-src/components/common/dialog/ModalSheet.vue'
  import { useOrProvideNavigationService } from '@vue-src/features/navigation/index.js'
  import { IconCheck } from '@vue-src/icons/index.js'
  import { computed } from 'vue'
  import { activeMobileMenuId } from './mobileMenuLayer.js'
  import type {
    MobileMenuContent,
    MobileMenuId,
    MobileMenuItem,
    MobileMenus,
  } from '../types.js'

  const props = defineProps<{
    menus: MobileMenus
  }>()

  const emit = defineEmits<{
    select: [menu: MobileMenuId, itemId: string]
  }>()

  const navigation = useOrProvideNavigationService()
  /** 当前展开菜单只从统一导航层栈派生，不维护组件内开关副本。 */
  const activeMenu = computed(() => activeMobileMenuId(navigation.layers.value))
  const activeContent = computed<MobileMenuContent | null>(() =>
    activeMenu.value === null ? null : props.menus[activeMenu.value],
  )

  /** 关闭当前底部菜单层。 */
  function closeMenu(): void {
    if (activeMenu.value !== null) navigation.dismiss('mobileMenu')
  }

  /** 行点击只上报动作，由图表宿主统一执行并决定是否收起菜单。 */
  function selectItem(item: MobileMenuItem): void {
    if (activeMenu.value === null || item.disabled) return
    emit('select', activeMenu.value, item.id)
  }
</script>
