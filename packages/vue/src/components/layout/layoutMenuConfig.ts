/** 布局菜单共享配置：多图联动条目与图标由桌面弹层和移动端布局面板共用。 */
import type { ChartSyncFlags } from '@vue-src/features/multi-chart/multiChartGrid.js'
import {
  IconArrowsHorizontal,
  IconClock,
  IconCrosshair,
  IconTarget,
} from '@vue-src/icons/index.js'
import type { Component } from 'vue'

/** 多图联动分组 id；与 useLayouts 的布局分组区分。 */
export const SYNC_GROUP_ID = 'multi-chart-sync'

/** 多图联动菜单项；顺序即展示顺序。 */
export const SYNC_ITEMS: ReadonlyArray<{
  readonly id: keyof ChartSyncFlags
  readonly label: string
  readonly icon: Component
}> = [
  { id: 'symbol', label: '品种联动', icon: IconTarget },
  { id: 'interval', label: '周期联动', icon: IconClock },
  { id: 'crosshair', label: '十字线同步', icon: IconCrosshair },
  { id: 'timeRange', label: '时间轴联动', icon: IconArrowsHorizontal },
]
