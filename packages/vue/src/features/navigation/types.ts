/**
 * 统一导航契约：可返回界面层、History 快照与导航服务接口。
 *
 * 约定：History API 是唯一事实来源，组件只读取层栈并调用服务动作，不直接操作 history。
 */
import type { InjectionKey, Ref } from 'vue'
import type { NavigatorTarget } from '@vue-src/components/common/navigation/types.js'
import type { IndicatorSelectorPage } from '@vue-src/components/indicator/types.js'
import type { SettingsPageId } from '@vue-src/components/settings/types.js'
import type { MobileMenuId } from '@vue-src/features/mobile-menu/types.js'
import type { ScriptEditorTarget } from '@vue-src/composables/chart/scriptEditor/types.js'
import type { SymbolSearchMode } from '@vue-src/components/symbol/types.js'

/** 可返回界面层的种类与完整载荷映射；新增层只扩展这里。 */
export interface NavigationLayerMap {
  /** 设置弹窗；带 target 为详情页，不带为设置根屏。 */
  settings: { readonly target?: NavigatorTarget<SettingsPageId> }
  /** 指标选择器：根层为 Navigator，target 为列表页并可选指标定位条目。 */
  indicatorSelector: { readonly target?: NavigatorTarget<IndicatorSelectorPage> }
  /** 商品搜索弹窗；owner 隔离多个选择器实例，mode 区分主品种与比较商品。 */
  symbolSearch: { readonly owner: string; readonly mode: SymbolSearchMode; readonly target?: NavigatorTarget }
  /** 警报脚本选择弹窗；target 指向脚本页面并可定位脚本条目。 */
  alertScriptSelector: { readonly target?: NavigatorTarget }
  /** 指标模板弹窗；owner 区分工具栏与移动菜单实例。 */
  indicatorTemplate: { readonly owner: string; readonly target?: NavigatorTarget }
  /** 侧边面板（Agent、警报、自选、对象树）。 */
  panel: { readonly panelId: string }
  /** Agent 会话列表抽屉。 */
  agentSessions: void
  /** 命令面板。 */
  commandPalette: void
  /** 脚本编辑器弹窗；带 target 为编辑详情页，不带为文件列表根页。 */
  scriptEditor: { readonly target?: ScriptEditorTarget }
  /** 移动端周期面板。 */
  periodSheet: void
  /** 移动端同屏布局面板。 */
  layoutSheet: void
  /** 移动端工作区标签下拉菜单。 */
  workspaceTabs: void
  /** 移动端底部菜单展开面板；menu 标识当前展示的分组菜单。 */
  mobileMenu: { readonly menu: MobileMenuId }
  /** 批量股票设置弹窗。 */
  batchStock: void
  /** 单个图元设置弹窗。 */
  drawingSettings: { readonly drawingId: string; readonly target?: NavigatorTarget }
}

export type NavigationLayerKind = keyof NavigationLayerMap

/** 单个可返回界面层；kind 唯一标识种类，其余字段是该层完整载荷。 */
export type NavigationLayer = {
  [K in NavigationLayerKind]: NavigationLayerMap[K] extends void
    ? { readonly kind: K }
    : { readonly kind: K } & NavigationLayerMap[K]
}[NavigationLayerKind]

/** 写入单个 history.state 的完整层栈快照；不保存任何派生字段。 */
export interface NavigationHistoryState {
  readonly kcqNavigation: readonly NavigationLayer[]
}

/** 导航服务的历史端口；仅实现与测试使用，不向业务组件暴露。 */
export interface NavigationHistoryPort {
  /** 读取当前历史项中的层栈；不存在本服务数据时返回 null。 */
  read(): readonly NavigationLayer[] | null
  /** 以新快照写入一条历史记录。 */
  push(layers: readonly NavigationLayer[]): void
  /** 原位替换当前历史项的完整快照。 */
  replace(layers: readonly NavigationLayer[]): void
  /** 按历史步数移动，负数表示后退。 */
  go(delta: number): void
  /** 监听历史回退并回传目标快照；无本服务数据时为 null。 */
  subscribe(listener: (layers: readonly NavigationLayer[] | null) => void): () => void
}

/** 统一导航服务：唯一拥有层栈和 History API 的入口。 */
export interface NavigationService {
  /** 当前层栈只读快照，顺序从底层到顶层。 */
  readonly layers: Readonly<Ref<readonly NavigationLayer[]>>

  /** 压入一层并新增一条 history 记录。 */
  push(layer: NavigationLayer): void

  /** 原位替换栈顶层，不新增返回步骤。 */
  replace(layer: NavigationLayer): void

  /** 返回一步；系统返回、手势返回与浏览器后退都通过 History 触发同一条路径。 */
  pop(): void

  /**
   * 关闭指定种类界面及其上方所有层。
   *
   * 用于整体关闭弹窗/面板（例如设置详情页直接关闭整个设置弹窗），
   * 与只后退一步的 pop 语义不同。
   */
  dismiss(kind: NavigationLayerKind): void
}

export const NAVIGATION_SERVICE: InjectionKey<NavigationService> =
  Symbol('navigation-service')
