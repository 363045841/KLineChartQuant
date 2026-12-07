<!-- 绘图样式控件：颜色、线宽与线型；只消费 Core 确认的可编辑字段。 -->
<template>
  <BaseTooltip v-if="style && canEdit('stroke')" content="颜色" placement="top" trigger-display="contents">
    <ColorPicker label="颜色" :model-value="style.stroke" @update:model-value="onColorChange" />
  </BaseTooltip>

  <DropMenu
    v-if="canEdit('strokeWidth')"
    label="线宽"
    :groups="widthGroups"
    trigger-size="sm"
    @select="(_groupId, value) => onWidthChange(Number(value))"
  >
    <template #trigger>
      <span class="selection-menu__value">{{ currentWidth }}px</span>
      <IconChevronDown class="selection-menu__chevron" aria-hidden="true" />
    </template>
  </DropMenu>

  <DropMenu
    v-if="canEdit('strokeStyle')"
    label="线型"
    :groups="styleGroups"
    trigger-size="sm"
    @select="selectLineStyle"
  >
    <template #trigger>
      <span class="selection-menu__value">{{ selectedStyleLabel }}</span>
      <IconChevronDown class="selection-menu__chevron" aria-hidden="true" />
    </template>
  </DropMenu>
</template>

<script setup lang="ts">
  import '@vue-src/components/common/menu/selection-menu.css'

  import { DEFAULT_DRAWING_STROKE_WIDTH } from '@363045841yyt/klinechart-core'
  import type { DrawingObject, DrawingStyle } from '@363045841yyt/klinechart-core/controllers'
  import { DRAWING_LINE_STYLE_OPTIONS } from '@363045841yyt/klinechart-core/engine/drawing'
  import ColorPicker from '@vue-src/components/color/impl/ColorPicker.vue'
  import DropMenu, { type DropMenuGroup } from '@vue-src/components/common/menu/DropMenu.vue'
  import BaseTooltip from '@vue-src/components/common/overlay/BaseTooltip.vue'
  import { computed } from 'vue'
  import IconChevronDown from '~icons/tabler/chevron-down'

  const props = defineProps<{
    drawings: ReadonlyArray<DrawingObject>
    editableStyleKeys: ReadonlyArray<keyof DrawingStyle>
  }>()

  const emit = defineEmits<{
    (e: 'updateStyle', style: Partial<DrawingStyle>): void
  }>()

  const widthOptions = [
    { label: '1px', value: '1' },
    { label: '2px', value: '2' },
    { label: '3px', value: '3' },
    { label: '4px', value: '4' },
    { label: '5px', value: '5' },
  ]

  const styleOptions = DRAWING_LINE_STYLE_OPTIONS

  /** 批量编辑展示首个图元的当前值；写入仅限 Core 确认的字段交集。 */
  const style = computed(() => props.drawings[0]?.style ?? null)
  const currentWidth = computed(
    () => style.value?.strokeWidth ?? DEFAULT_DRAWING_STROKE_WIDTH,
  )

  const widthGroups = computed<DropMenuGroup[]>(() => [
    {
      id: 'width',
      label: '',
      items: widthOptions.map((option) => ({
        id: option.value,
        label: option.label,
        selection: 'radio',
        checked: Number(option.value) === currentWidth.value,
      })),
    },
  ])

  const styleGroups = computed<DropMenuGroup[]>(() => [
    {
      id: 'style',
      label: '',
      items: styleOptions.map((option) => ({
        id: option.value,
        label: option.label,
        selection: 'radio',
        checked: option.value === (style.value?.strokeStyle ?? 'solid'),
      })),
    },
  ])

  const selectedStyleLabel = computed(
    () =>
      styleOptions.find((option) => option.value === (style.value?.strokeStyle ?? 'solid'))?.label,
  )

  /** 从菜单选项中解析线型，再提交类型明确的样式变更。 */
  function selectLineStyle(_groupId: string, value: string): void {
    const option = styleOptions.find((option) => option.value === value)
    if (option?.value === 'solid' || option?.value === 'dashed' || option?.value === 'dotted') {
      onLineStyleChange(option.value)
    }
  }

  function canEdit(key: keyof DrawingStyle): boolean {
    return props.editableStyleKeys.includes(key)
  }

  function onColorChange(color: string) {
    emit('updateStyle', { stroke: color })
  }

  function onWidthChange(width: number) {
    emit('updateStyle', { strokeWidth: width })
  }

  function onLineStyleChange(style: 'solid' | 'dashed' | 'dotted') {
    emit('updateStyle', { strokeStyle: style })
  }
</script>

