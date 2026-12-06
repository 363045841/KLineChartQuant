<!-- 设置下拉：统一包装 DropMenu，所有设置域不再直接使用原生 select。 -->
<template>
  <DropMenu
    :label="label"
    :groups="groups"
    class="selection-menu"
    :fill="fill"
    @select="(_groupId, itemId) => emit('update', itemId)"
  >
    <template #trigger>
      <span class="selection-menu__value">{{ selectedLabel }}</span>
      <IconChevronDown class="selection-menu__chevron" aria-hidden="true" />
    </template>
  </DropMenu>
</template>

<script setup lang="ts">
  import '@vue-src/components/common/menu/selection-menu.css'

  import type { SettingField, SettingOption } from '@363045841yyt/klinechart-core'
  import DropMenu, { type DropMenuGroup } from '@vue-src/components/common/menu/DropMenu.vue'
  import { computed } from 'vue'
  import IconChevronDown from '~icons/tabler/chevron-down'

  const props = withDefaults(
    defineProps<{
      value: unknown
      /** 通用字段直接传 field；复合编辑器可只传 label/options。 */
      field?: SettingField
      label?: string
      options?: readonly SettingOption[]
      fill?: boolean
      drawing?: unknown
    }>(),
    {
      field: undefined,
      label: '',
      options: undefined,
      fill: false,
      drawing: undefined,
    },
  )

  const emit = defineEmits<{ update: [value: string] }>()

  const label = computed(() => props.label || props.field?.label || '')
  const options = computed(() => props.options ?? props.field?.options ?? [])

  /** 下拉选项统一转成 DropMenu 分组；显示文案与存储值分离。 */
  const groups = computed<DropMenuGroup[]>(() => [
    {
      id: props.field?.path ?? props.label ?? 'settings-select',
      label: '',
      items: options.value.map((option) => ({
        id: option.value,
        label: option.label,
        selection: 'radio',
        checked: option.value === String(props.value ?? ''),
      })),
    },
  ])

  const selectedLabel = computed(
    () => options.value.find((option) => option.value === String(props.value ?? ''))?.label ?? '',
  )
</script>
