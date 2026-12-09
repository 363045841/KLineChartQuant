/** 轴菜单绑定一条已提交的轴：目标由宿主控件所在的轴列决定，菜单不提供轴选择。 */

import type { AxisConfigMap, AxisConfiguration } from '@363045841yyt/klinechart-core'
import {
  AUTO_PRICE_AXIS_RANGE_MODES,
  type AutoPriceAxisRangeMode,
  PRICE_AXIS_RANGE_MODE,
  ScaleType,
} from '@363045841yyt/klinechart-core/config'
import type { ChartController } from '@363045841yyt/klinechart-core/controllers'
import type { ReadonlySignal } from '@363045841yyt/klinechart-core/reactivity'
import type { DropMenuGroup, DropMenuItem } from '@vue-src/components/common/menu/DropMenu.vue'
import { type ComputedRef, computed, type Ref } from 'vue'
import { useControllerSignal } from './useControllerSignal.js'

const GROUP = {
  TYPE: 'scaleType',
  RANGE: 'rangeMode',
  RESET: 'reset',
  POSITION: 'side',
} as const
const RESET_AXIS = 'reset-axis'
/** 自动开关：勾选回到自动拟合，取消进入手动；本身不是一种范围口径。 */
const AUTO_TOGGLE = 'auto-range'

/** 自动口径的界面文案；顺序由共用常量决定。 */
const RANGE_LABELS: Readonly<Record<AutoPriceAxisRangeMode, string>> = {
  [PRICE_AXIS_RANGE_MODE.All]: '全部数据',
  [PRICE_AXIS_RANGE_MODE.Bars]: '仅缩放价格图表',
  [PRICE_AXIS_RANGE_MODE.Ratio]: '固定 K 线占比',
}

/** 轴菜单的快捷按钮；勾选态与命令都由绑定轴决定。 */
export interface AxisShortcut {
  group: string
  on: string
  off: string
  label: string
  text: string
}

/** 轴菜单只读取轴配置与轴命令。 */
export type AxisMenuController = {
  readonly axisConfigs: ReadonlySignal<AxisConfigMap>
  readonly paneGeometry: ChartController['paneGeometry']
  readonly axes: Pick<
    ChartController['axes'],
    'configuration' | 'setScaleType' | 'setRangeMode' | 'setSide' | 'resetAxis'
  >
}

/** 轴菜单对宿主的稳定投影。 */
export interface AxisMenuModel {
  readonly groups: ComputedRef<ReadonlyArray<DropMenuGroup>>
  readonly select: (groupId: string, itemId: string) => void
  readonly shortcuts: ReadonlyArray<AxisShortcut>
  readonly selectShortcut: (shortcut: AxisShortcut) => void
  readonly isShortcutSelected: (shortcut: AxisShortcut) => boolean
  readonly configuration: ComputedRef<AxisConfiguration | null>
}

/**
 * 生成单条轴的类型、范围、重置与显示侧命令。
 *
 * @param controller 图表控制器
 * @param axisId 读取宿主当前目标；不保存初始化时的轴身份
 */
export function useAxisMenu(
  controller: Ref<AxisMenuController | null>,
  axisId: () => string | undefined,
): AxisMenuModel {
  // 先读配置信号与几何信号建立响应式依赖，再读取同步派生的完整配置。
  const configs = useControllerSignal(
    controller,
    (chart) => chart.axisConfigs,
    () => ({}),
  )
  const geometry = useControllerSignal(
    controller,
    (chart) => chart.paneGeometry,
    () => [],
  )
  const configuration = computed(() => {
    void configs.value
    void geometry.value
    const target = axisId()
    return target === undefined || controller.value === null
      ? null
      : controller.value.axes.configuration(target)
  })
  const shortcuts: ReadonlyArray<AxisShortcut> = [
    {
      group: GROUP.RANGE,
      on: AUTO_TOGGLE,
      off: PRICE_AXIS_RANGE_MODE.Manual,
      label: '自动',
      text: 'A',
    },
    { group: GROUP.TYPE, on: ScaleType.Log, off: ScaleType.Linear, label: '对数', text: 'L' },
  ]

  const groups = computed<ReadonlyArray<DropMenuGroup>>(() => {
    const config = configuration.value
    const blocked = config === null
    const manual = config?.config.range.mode === PRICE_AXIS_RANGE_MODE.Manual
    const percentReady = config !== null && config.baseValue !== null && config.baseValue !== 0
    const rangeItems: DropMenuItem[] = [
      {
        id: AUTO_TOGGLE,
        label: '自动',
        disabled: blocked,
        checked: !manual,
        selection: 'checkbox',
      },
    ]
    // 口径由轴的配置下发：只有多个自动口径可选时才需要单选组。
    if (config) {
      const autoModes = config.availableRangeModes.filter(
        (mode): mode is AutoPriceAxisRangeMode => mode !== PRICE_AXIS_RANGE_MODE.Manual,
      )
      if (autoModes.length > 1)
        for (const mode of autoModes)
          rangeItems.push({
            id: mode,
            label: RANGE_LABELS[mode],
            disabled: manual,
            checked: config.config.range.mode === mode,
            selection: 'radio',
          })
    }
    return [
      {
        id: GROUP.TYPE,
        label: '轴类型',
        items: [
          {
            id: ScaleType.Log,
            label: '对数',
            disabled: blocked,
            checked: config?.config.scale.type === ScaleType.Log,
            selection: 'radio',
          },
          {
            id: ScaleType.Linear,
            label: '数值',
            disabled: blocked,
            checked: config?.config.scale.type === ScaleType.Linear,
            selection: 'radio',
          },
          {
            id: ScaleType.Percent,
            label: percentReady ? '百分比' : '百分比（需要基准值）',
            disabled: blocked || !percentReady,
            checked: config?.config.scale.type === ScaleType.Percent,
            selection: 'radio',
          },
        ],
      },
      { id: GROUP.RANGE, label: '纵轴模式', items: rangeItems },
      {
        id: GROUP.POSITION,
        label: '位置',
        items: [
          {
            id: 'left',
            label: '左侧',
            checked: config?.config.side === 'left',
            selection: 'radio',
          },
          {
            id: 'right',
            label: '右侧',
            checked: config?.config.side === 'right',
            selection: 'radio',
          },
        ],
      },
      {
        id: GROUP.RESET,
        label: '重置',
        items: [{ id: RESET_AXIS, label: '重置坐标轴', disabled: blocked }],
      },
    ]
  })

  /** 轴命令只作用于绑定轴；显示侧也是轴配置。 */
  function select(groupId: string, itemId: string): void {
    const chart = controller.value
    const target = axisId()
    const config = configuration.value
    if (!chart || target === undefined || config === null) return
    if (groupId === GROUP.POSITION && (itemId === 'left' || itemId === 'right')) {
      chart.axes.setSide(target, itemId)
      return
    }
    if (groupId === GROUP.RANGE && itemId === AUTO_TOGGLE) {
      chart.axes.setRangeMode(
        target,
        config.config.range.mode === PRICE_AXIS_RANGE_MODE.Manual
          ? PRICE_AXIS_RANGE_MODE.All
          : PRICE_AXIS_RANGE_MODE.Manual,
      )
      return
    }
    if (groupId === GROUP.RANGE && itemId === PRICE_AXIS_RANGE_MODE.Manual) {
      chart.axes.setRangeMode(target, PRICE_AXIS_RANGE_MODE.Manual)
      return
    }
    if (groupId === GROUP.RANGE && isAutoRangeItem(itemId)) {
      chart.axes.setRangeMode(target, itemId)
      return
    }
    if (
      groupId === GROUP.TYPE &&
      (itemId === ScaleType.Log || itemId === ScaleType.Linear || itemId === ScaleType.Percent)
    )
      chart.axes.setScaleType(target, itemId)
    else if (groupId === GROUP.RESET && itemId === RESET_AXIS) chart.axes.resetAxis(target)
  }

  /** 菜单项 id 即口径取值，命令入口只接受已声明的自动口径。 */
  function isAutoRangeItem(itemId: string): itemId is AutoPriceAxisRangeMode {
    return (AUTO_PRICE_AXIS_RANGE_MODES as ReadonlyArray<string>).includes(itemId)
  }

  /** 快捷按钮的按下态与菜单同源：读菜单数据里的 checked。 */
  function isShortcutSelected(shortcut: AxisShortcut): boolean {
    const group = groups.value.find((candidate) => candidate.id === shortcut.group)
    return group?.items.some((item) => item.id === shortcut.on && item.checked === true) === true
  }
  function selectShortcut(shortcut: AxisShortcut): void {
    select(shortcut.group, isShortcutSelected(shortcut) ? shortcut.off : shortcut.on)
  }
  return { groups, select, shortcuts, selectShortcut, isShortcutSelected, configuration }
}
