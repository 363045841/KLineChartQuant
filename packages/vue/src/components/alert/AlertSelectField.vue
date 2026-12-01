<!-- 警报表单的共享选择字段：字段排版与菜单外观都来自通用组件，多选时菜单保持展开。 -->
<template>
  <BaseField :label="label" v-slot="{ controlAttrs }">
    <DropMenu
      class="alert-select-field"
      :label="label"
      :trigger-id="controlAttrs.id"
      :groups="groups"
      :keep-open-on-select="multiple"
      trigger-variant="field"
      :tooltip="false"
      @select="(_, id) => emit('select', id)"
    >
      <template #trigger>
        <span class="selection-menu__value">{{ display }}</span>
        <IconChevronDown class="selection-menu__chevron" aria-hidden="true" />
      </template>
    </DropMenu>
  </BaseField>
</template>

<script setup lang="ts">
  import BaseField from '@vue-src/components/common/form/BaseField.vue'
  import DropMenu, { type DropMenuGroup } from '@vue-src/components/common/menu/DropMenu.vue'
  import type { DropMenuItem } from '@vue-src/components/common/menu/dropMenuTypes.js'
  import '@vue-src/components/common/menu/selection-menu.css'
  import { computed } from 'vue'
  import IconChevronDown from '~icons/tabler/chevron-down'

  const props = withDefaults(
    defineProps<{
      label: string
      /** 单选为当前值，多选为已选值集合。 */
      selected: string | readonly string[]
      options: readonly { id: string; label: string; disabled?: boolean }[]
      multiple?: boolean
    }>(),
    { multiple: false },
  )
  const emit = defineEmits<{ select: [id: string] }>()

  const chosen = computed(() =>
    typeof props.selected === 'string' ? [props.selected] : props.selected,
  )
  const display = computed(() => {
    const labels = props.options
      .filter((option) => chosen.value.includes(option.id))
      .map((option) => option.label)
    return labels.length > 0 ? labels.join('、') : '未选择'
  })
  const groups = computed<readonly DropMenuGroup[]>(() => [
    {
      id: 'options',
      label: '',
      items: props.options.map((option): DropMenuItem => {
        const item = {
          id: option.id,
          label: option.label,
          ...(option.disabled === undefined ? {} : { disabled: option.disabled }),
          checked: chosen.value.includes(option.id),
        }
        return props.multiple
          ? { ...item, selection: 'checkbox' }
          : { ...item, selection: 'radio' }
      }),
    },
  ])
</script>

<style scoped>
  /* 下拉触发器铺满字段宽度；高度保持内容驱动，说明文字才能留在字段盒内。 */
  .alert-select-field {
    width: 100%;
    --control-button-width: 100%;
  }
</style>
