/** 布局默认值：默认布局身份与单主窗格工作区形状只在这里出现。 */
import type { ChartWorkspaceId } from '../../../foundation/types/chartView.js'
import { AXIS_GROUP_PRICE, createAxisConfig, priceAxisId } from '../../pane/axisGroups.js'
import { MAIN_PANE_ID } from '../../pane/types.js'
import type { LayoutWorkspace } from '../types.js'

/** 默认布局身份；运行时校验与迁移补位共用。 */
export const DEFAULT_LAYOUT_ID = 'default'

/** 默认布局名称；运行时校验与迁移补位共用。 */
export const DEFAULT_LAYOUT_NAME = '默认布局'

/**
 * 新布局工作区：单 main Pane 加完整价格轴配置。
 *
 * @param workspaceId 工作区身份，决定价格轴的创建默认值
 * @returns 不含指标实例的完整工作区
 */
export function createDefaultLayoutWorkspace(workspaceId: ChartWorkspaceId): LayoutWorkspace {
  return {
    instances: [],
    paneSpecs: [{ id: MAIN_PANE_ID, ratio: 1 }],
    axes: {
      [priceAxisId(MAIN_PANE_ID)]: createAxisConfig(workspaceId, AXIS_GROUP_PRICE),
    },
  }
}
