<!-- 主菜单分组行：完整拥有主按钮与尾部状态/动作的排列，group 为顶层行必填契约。 -->
<template>
  <div class="drop-menu__item" :data-group-id="group.id" :data-item-id="item.id">
    <slot
      name="main"
      :item="item"
      :group="group"
      :semantics="semantics"
      :select="activate"
    >
      <DropMenuItemButton
        :item="item"
        :semantics="semantics"
        :show-icon="showIcon"
        :show-check="showCheck"
        :expanded="expanded"
        @activate="activate"
      />
    </slot>
    <span v-if="hasTrailing" class="drop-menu__item-trailing">
      <span class="drop-menu__item-state">
        <DropMenuCheck :checked="item.checked" />
        <slot name="status" :item="item" :group="group" />
      </span>
      <span class="drop-menu__item-action">
        <slot name="action" :item="item" :group="group" />
      </span>
    </span>
  </div>
</template>

<script setup lang="ts">
  import { computed, useSlots } from 'vue'
  import DropMenuCheck from './DropMenuCheck.vue'
  import DropMenuItemButton from './DropMenuItemButton.vue'
  import type { DropMenuGroup, DropMenuItem, MenuPopupSemantics } from './dropMenuTypes.js'

  const props = withDefaults(
    defineProps<{
      /** 当前菜单项。 */
      item: DropMenuItem
      /** 所属菜单分组；顶层分组行必填。 */
      group: DropMenuGroup
      /** 是否保留左侧图标槽位。 */
      showIcon?: boolean
      /** 主按钮内是否由 DropMenuItemButton 渲染勾选标记；主菜单由尾部统一承担。 */
      showCheck?: boolean
      /** 子菜单展开态。 */
      expanded?: boolean
      /** 面板语义。 */
      semantics?: MenuPopupSemantics
    }>(),
    {
      showIcon: false,
      showCheck: true,
      semantics: 'menu',
    },
  )

  const emit = defineEmits<{ activate: [] }>()
  const slots = useSlots()

  /** 只有勾选态或尾部插槽确实存在时才保留尾部位，避免给空白行制造额外宽度。 */
  const hasTrailing = computed(
    () =>
      props.item.checked !== undefined || Boolean(slots.status) || Boolean(slots.action),
  )

  /** 统一触发激活事件，兼容自定义主按钮插槽的 select 回调。 */
  function activate(): void {
    emit('activate')
  }
</script>
