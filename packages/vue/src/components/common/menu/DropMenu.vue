<!--
  下拉菜单：触发器 + 受控面板。
  开关状态与焦点意图由自身持有，面板只按 open 渲染、把关闭意图回传；
  触发器变体与选中值外观由菜单原语统一提供，调用方不再拼接值文本与箭头。
-->
<template>
  <BaseTooltip
    :content="tooltip ? label : ''"
    :placement="tooltipPlacement"
    :disabled="open || disabled"
  >
    <ControlTrigger
      v-bind="triggerProps"
      :id="triggerId"
      :label="label"
      :disabled="disabled"
    >
      <template v-if="$slots.trigger">
        <slot name="trigger" :open="open" />
      </template>
      <template v-else-if="triggerValue !== undefined">
        <slot name="trigger-leading" :open="open" />
        <span class="drop-menu__trigger-value">{{ triggerValue }}</span>
        <slot name="trigger-trailing" :open="open" />
        <IconChevronDown class="drop-menu__trigger-chevron" aria-hidden="true" />
      </template>
      <template v-else>{{ label }}</template>
    </ControlTrigger>
  </BaseTooltip>
  <MenuSurface
    ref="surface"
    v-bind="menuProps"
    :label="label"
    :groups="groups"
    :empty-text="emptyText"
    :density="density"
    :keep-open-on-select="keepOpenOnSelect"
    :placement="placement"
    :semantics="semantics"
    @open="emit('open')"
    @close="emit('close')"
    @select="onSelect"
  >
    <template v-if="$slots.header" #header>
      <slot name="header" />
    </template>
    <template v-if="$slots.footer" #footer>
      <slot name="footer" />
    </template>
    <template v-if="$slots.item" #item="scope">
      <slot name="item" v-bind="scope" />
    </template>
    <template v-if="$slots['item-status']" #item-status="scope">
      <slot name="item-status" v-bind="scope" />
    </template>
    <template v-if="$slots['item-action']" #item-action="scope">
      <slot name="item-action" v-bind="scope" />
    </template>
  </MenuSurface>
</template>

<script setup lang="ts">
  import './drop-menu.css'

  import BaseTooltip from '@vue-src/components/common/overlay/BaseTooltip.vue'
  import type { TooltipPlacement } from '@vue-src/composables/ui/useTooltip.js'
  import { IconChevronDown } from '@vue-src/icons/index.js'
  import { computed, useAttrs, useTemplateRef } from 'vue'
  import ControlTrigger from './ControlTrigger.vue'
  import type {
    DropMenuGroup,
    DropMenuItemAuxSlotScope,
    DropMenuItemSlotScope,
    MenuPopupSemantics,
  } from './dropMenuTypes.js'
  import MenuSurface from './MenuSurface.vue'
  import { useMenuButton } from './useMenuButton.js'

  export type { DropMenuGroup, DropMenuItem } from './dropMenuTypes.js'

  defineOptions({ inheritAttrs: false })

  const props = withDefaults(
    defineProps<{
      label: string
      groups: ReadonlyArray<DropMenuGroup>
      /** 面板语义：纯菜单项用 menu；行内带按钮或输入时用 dialog。 */
      semantics?: MenuPopupSemantics
      disabled?: boolean
      triggerSize?: 'sm'
      /** 触发器外观：field 用于表单字段，select 用于紧凑单选，默认是工具栏按钮。 */
      triggerVariant?: 'default' | 'field' | 'select'
      /** 选中值展示文本；提供时由菜单统一渲染值文本与展开箭头。 */
      triggerValue?: string
      /** 触发按钮 id；表单可见标签用它建立关联。 */
      triggerId?: string
      /** 菜单相对触发按钮的弹出方向。 */
      placement?: 'auto' | 'top' | 'bottom'
      /** 触发器提示方向；默认向上，顶部工具栏这类触发器贴页面顶边时传 bottom。 */
      tooltipPlacement?: TooltipPlacement
      /** 触发器是否展示提示；文字已表达含义的入口可关闭。 */
      tooltip?: boolean
      /** 分组为空时展示的提示；未提供时不渲染空提示。 */
      emptyText?: string
      /** 下拉默认使用紧凑行高。 */
      density?: 'compact' | 'loose'
      /** 菜单项选中后是否保持打开。 */
      keepOpenOnSelect?: boolean
      /** 撑满父容器：设置行里的下拉与输入同宽，轴边入口占满整格。 */
      fill?: boolean
    }>(),
    {
      triggerValue: undefined,
      tooltipPlacement: 'top',
      tooltip: true,
      density: 'compact',
      semantics: 'menu',
      triggerVariant: 'default',
    },
  )

  const emit = defineEmits<{
    select: [groupId: string, itemId: string, parentId?: string]
    open: []
    close: []
  }>()

  defineSlots<{
    header?: () => unknown
    footer?: () => unknown
    trigger?: (scope: { readonly open: boolean }) => unknown
    'trigger-leading'?: (scope: { readonly open: boolean }) => unknown
    'trigger-trailing'?: (scope: { readonly open: boolean }) => unknown
    item?: (scope: DropMenuItemSlotScope) => unknown
    'item-status'?: (scope: DropMenuItemAuxSlotScope) => unknown
    'item-action'?: (scope: DropMenuItemAuxSlotScope) => unknown
  }>()

  const attrs = useAttrs()
  const surface = useTemplateRef<InstanceType<typeof MenuSurface>>('surface')
  const { buttonProps, menuProps } = useMenuButton(
    () => surface.value?.focusFirst(),
    props.semantics,
  )
  const open = computed(() => menuProps.value.open)
  const triggerProps = computed(() => ({
    ...buttonProps.value,
    ...attrs,
    class: [
      'drop-menu__trigger',
      attrs.class,
      {
        'control-button--sm': props.triggerSize === 'sm',
        'control-button--field': props.triggerVariant === 'field',
        'drop-menu__trigger--select': props.triggerVariant === 'select',
        'control-button--fill': props.fill,
      },
    ],
  }))

  /** 选择事件按原有参数个数转发：顶层两项，二级菜单带父项 id。 */
  function onSelect(groupId: string, itemId: string, parentId?: string): void {
    if (parentId === undefined) emit('select', groupId, itemId)
    else emit('select', groupId, itemId, parentId)
  }
</script>
