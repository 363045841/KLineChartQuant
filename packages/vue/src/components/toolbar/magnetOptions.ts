/**
 * 磁吸档位的展示与行为选项：左栏磁吸菜单与移动端底部绘图菜单共用同一份定义。
 */
import { MagnetMode } from '@363045841yyt/klinechart-core/controllers'
import { IconMagnet, IconMagnetFilled, IconMagnetOff } from '@vue-src/icons/index.js'
import type { Component } from 'vue'

/** 一个磁吸档位的标题与图标；id 即 Core MagnetMode 取值。 */
export interface MagnetOption {
  readonly id: MagnetMode
  readonly label: string
  readonly icon: Component
}

/** 按档位索引的磁吸选项；当前档位与菜单项都从这里派生。 */
export const MAGNET_OPTIONS: Readonly<Record<MagnetMode, MagnetOption>> = Object.freeze({
  [MagnetMode.Strong]: {
    id: MagnetMode.Strong,
    label: '强磁铁',
    icon: IconMagnetFilled,
  },
  [MagnetMode.Weak]: {
    id: MagnetMode.Weak,
    label: '弱磁铁',
    icon: IconMagnet,
  },
  [MagnetMode.Off]: {
    id: MagnetMode.Off,
    label: '关闭磁吸',
    icon: IconMagnetOff,
  },
})

/** 磁吸菜单固定顺序：强、弱、关闭。 */
export const MAGNET_OPTION_LIST: readonly MagnetOption[] = Object.freeze([
  MAGNET_OPTIONS[MagnetMode.Strong],
  MAGNET_OPTIONS[MagnetMode.Weak],
  MAGNET_OPTIONS[MagnetMode.Off],
])
