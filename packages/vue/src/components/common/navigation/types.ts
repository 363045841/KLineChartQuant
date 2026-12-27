/** 通用 Navigator 契约：设置、指标等弹窗共用同一套分组、页面、条目与搜索目标模型。 */
import type { Component } from 'vue'
import type { IndicatorSelectorPage } from '@vue-src/components/indicator/types.js'
import type { SettingsPageId } from '@vue-src/components/settings/types.js'

/** 页面内可搜索的条目；列表行与设置字段共用同一身份、标签和关键词契约。 */
export interface NavigatorItemDescriptor {
  readonly id: string
  readonly label: string
  readonly keywords?: readonly string[]
}

/** Navigator 中的一页；图标、标签、关键词与可定位条目统一由这里描述。 */
export interface NavigatorPageDescriptor<Page extends string = string> {
  readonly id: Page
  readonly label: string
  readonly icon: Component
  readonly keywords?: readonly string[]
  readonly items: readonly NavigatorItemDescriptor[]
}

/** Navigator 分组；同组页面按声明顺序排列。 */
export interface NavigatorGroup<Page extends string = string> {
  readonly id: string
  readonly label: string
  readonly pages: readonly NavigatorPageDescriptor<Page>[]
}

/** Navigator 目标：页面级打开，或页面内定位到某一条目。 */
export interface NavigatorTarget<Page extends string = string> {
  readonly page: Page
  readonly item?: string
}

/** 搜索命中结果；item 缺省表示命中页面本身。 */
export interface NavigatorSearchResult<Page extends string = string> {
  readonly group: NavigatorGroup<Page>
  readonly page: NavigatorPageDescriptor<Page>
  readonly item?: NavigatorItemDescriptor
}

/** 使用统一 Navigator 弹窗的导航层种类。 */
export type NavigatorLayerKind = 'settings' | 'indicatorSelector'

/** 每种 Navigator 层的页面 ID 联合；用于运行时校验持久化 history。 */
export type NavigatorPageId = SettingsPageId | IndicatorSelectorPage
