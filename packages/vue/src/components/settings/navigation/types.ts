/** 设置导航契约：关闭、Navigator 根屏与详情页构成唯一路由状态。 */
import type { Ref } from 'vue'
import type { SettingsPageId, SettingsTarget } from '../types.js'

/** 设置窗口的完整路由；关闭态没有活动屏幕。 */
export type SettingsRoute =
  | { readonly kind: 'closed' }
  | { readonly kind: 'navigator' }
  | { readonly kind: 'detail'; readonly target: SettingsTarget<SettingsPageId> }

/** 所有设置入口共享的唯一导航控制器。 */
export interface SettingsNavigation {
  /** 当前只读路由；页面与布局只从这一份状态派生。 */
  readonly route: Readonly<Ref<SettingsRoute>>
  /** 打开 Navigator 根屏；宽屏由设置壳派生默认详情页。 */
  openRoot(): void
  /** 打开指定设置页或设置项目标。 */
  openDetail(target: SettingsTarget<SettingsPageId>): void
  /** 返回上一级：详情回到 Navigator，Navigator 再回到关闭态。 */
  back(): void
  /** 直接关闭设置。 */
  close(): void
}
