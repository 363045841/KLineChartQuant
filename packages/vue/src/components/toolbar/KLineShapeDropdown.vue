<!-- K 线形态选择：触发器与菜单项均以原生 18×18 KCQ Hairline Precision 图标领航，状态与文案复用 Core 设置定义。 -->
<template>
  <DropMenu :label="settingLabel" :groups="groups" tooltip-placement="bottom" @select="select">
    <template #trigger>
      <component :is="selectedIcon" class="kline-shape-glyph" aria-hidden="true" />
      <span class="selection-menu__value">{{ selectedLabel }}</span>
      <IconChevronDown class="selection-menu__chevron" aria-hidden="true" />
    </template>
  </DropMenu>
</template>

<script setup lang="ts">
  import '@vue-src/components/common/menu/selection-menu.css'

  import { type ChartSettings, DEFAULT_SETTINGS } from '@363045841yyt/klinechart-core/config'
  import DropMenu, { type DropMenuGroup } from '@vue-src/components/common/menu/DropMenu.vue'
  import { getKlcIconComponent, IconCandlestick, IconChevronDown } from '@vue-src/icons/index.js'
  import { computed } from 'vue'

  type KLineShape = NonNullable<ChartSettings['klineShape']>
  const props = withDefaults(
    defineProps<{
      modelValue?: KLineShape
      /** 当前品种不支持、需要置灰的形态值（如缺少原始逐笔成交时的足迹图）。 */
      disabledValues?: readonly string[]
    }>(),
    {
      modelValue: 'candlestick',
      disabledValues: () => [],
    },
  )
  const emit = defineEmits<{ 'update:modelValue': [shape: KLineShape] }>()

  // Core 设置 key；分组标题与触发器提示都取自该定义，避免与 Core 文案重复维护。
  const KLINE_SHAPE_SETTING_KEY = 'klineShape'
  const klineShapeSetting = DEFAULT_SETTINGS.find(
    (setting) => setting.path === KLINE_SHAPE_SETTING_KEY,
  )
  const settingLabel = klineShapeSetting?.label ?? ''
  const options = klineShapeSetting?.options ?? []

  function resolveShapeIcon(shape: string) {
    return getKlcIconComponent(shape) ?? IconCandlestick
  }

  const groups = computed<DropMenuGroup[]>(() => [
    {
      id: KLINE_SHAPE_SETTING_KEY,
      label: settingLabel,
      items: options.map((option) => ({
        id: option.value,
        label: option.label,
        icon: resolveShapeIcon(option.value),
        disabled: props.disabledValues.includes(option.value),
        checked: option.value === props.modelValue,
        selection: 'radio',
      })),
    },
  ])
  const selectedIcon = computed(() => resolveShapeIcon(props.modelValue))
  const selectedLabel = computed(
    () => options.find((option) => option.value === props.modelValue)?.label,
  )
  function select(_groupId: string, itemId: string): void {
    const option = options.find((option) => option.value === itemId)
    if (option) emit('update:modelValue', option.value)
  }
</script>

<style scoped>
  .kline-shape-glyph {
    width: 18px;
    height: 18px;
    flex: 0 0 auto;
  }
</style>
