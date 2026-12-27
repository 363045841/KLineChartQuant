# 公共 Navigator 弹窗与设置响应式导航

## 目标

所有需要分栏导航或搜索定位的弹窗共用唯一 `NavigatorDialog`：设置、指标选择器、商品与比较商品搜索、警报脚本、指标模板、图元设置都投影为 Navigator 分组/页面/条目。宽屏显示 Navigator 与详情双栏，compact 视口显示两个全屏页面；不再维护另一套弹窗壳、顶部 tabs 区域或局部响应式状态。

## 路由与所有权

`features/navigation` 的统一 `NavigationService` 是唯一导航与 History 所有者。每种弹窗使用自己的导航层，但共用同一 `NavigatorTarget` 契约：

```ts
type NavigatorTarget<Page extends string = string> = {
  readonly page: Page
  readonly item?: string
}
```

- `settings` / `indicatorSelector`：root 层表示 Navigator 根屏，`target` 表示详情页并可选条目；
- `symbolSearch`：`owner` 隔离选择器实例，`mode` 区分主品种与比较商品，`target` 是来源页面；
- `alertScriptSelector` / `indicatorTemplate` / `drawingSettings`：同样以可选 `target` 表示当前 Navigator 页面；
- `scriptsNavigation.ts`、`symbol/useSymbolSourcePicker.ts` 与各弹窗只负责读取层栈并调用 `push` / `pop` / `dismiss`，不直接操作浏览器 `history`。

`NavigatorDialog` 是受控组件：父级传入 `open`、`target` 与 `groups`，通过 `@select` / `@back` / `@close` 更新 History 层。点击目录或搜索结果压入目标层，返回箭头与系统返回走 `pop()`，关闭按钮与遮罩走 `dismiss()`。

## 统一结构与交互

- `NavigatorDialog`：唯一公共弹窗骨架，负责 `BaseModal`、统一 header、compact 全屏、双栏/两屏切换、焦点交接与详情底部动作插槽。
- `NavigatorPanel`：固定搜索框、目录或搜索结果，以及 `OverlayScrollArea`；支持外部受控搜索词（商品远程搜索复用同一查询）。
- `NavigatorGroups` / `NavigatorResults`：渲染公共 `NavigatorGroup` 契约与公共搜索模型。
- `NavigatorDetail`：独立滚动详情、内容安全区、底部 `ModalActions` 与焦点入口。
- 布局模式仍由 `features/layout` 唯一提供：宽屏居中双栏，compact 使用 `BaseModal presentation="fullscreen"`，隐藏的一侧保持挂载并用 `inert` / `aria-hidden` 隔离。布局结果写入 `data-dialog-layout`，组件内不散写断点。
- `BaseModal` 只保留原生 dialog 原语与 header/body/footer，不再提供 tabs 插槽；弹窗内部不再使用 Tab 组件表示页面切换。

## 焦点策略

设置域与公共 Navigator 禁止把搜索框或表单控件作为打开/跳转的自动焦点目标，避免移动端弹出虚拟键盘：

- `NavigatorDialog` 使用 `initial-focus="container"` 把初始焦点落在表面容器；
- compact 屏幕切换只聚焦详情容器或当前 Navigator 页面链接，不回退到搜索框；
- 设置定位 `useSettingsJump` 只滚动与高亮，不调用 `focus()`；
- 商品搜索的搜索词由用户主动输入，打开弹窗不自动聚焦。

## 验证

- 统一 `NavigationService` 覆盖 push / replace / pop / dismiss、非法快照校验与新弹窗层 round-trip；
- `resolveLayoutMode` 覆盖 compact / wide 阈值；
- 设置弹窗集成测试覆盖 compact 单屏切换、返回 Navigator 与关闭；
- 各重写弹窗测试覆盖 Navigator 页面渲染、搜索结果选择、History 关闭与行为回归。
