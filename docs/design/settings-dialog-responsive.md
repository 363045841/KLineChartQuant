# 设置弹窗响应式导航

## 目标

设置弹窗只有一套组件树、一份路由状态和一套视觉 Token：宽屏显示 Navigator 与详情双栏，compact 视口显示两个全屏单栏页面。移动端不复制页面、不增加 `isMobile` 分支，也不为不同形态维护第二份导航状态。

## 路由与所有权

设置界面不再单独维护路由状态。`features/navigation` 的统一 `NavigationService` 是唯一导航所有者，设置根屏与详情页分别表现为 `settings` 层：

```ts
type SettingsLayer =
  | { kind: 'settings' }
  | { kind: 'settings'; target: SettingsTarget<SettingsPageId> }
```

`settingsNavigation.ts` 只包含派生与适配逻辑：从统一层栈中取最上方的 `settings` 层，通过 `openSettings(navigation, target)` 压入根屏或详情页。`SettingsDialog` 关闭按钮调用 `navigation.dismiss('settings')`，返回箭头与系统返回都走 `navigation.pop()`；组件通过 `useSettingsLayer` 读取派生路由，不持有第二份开关状态。

设置宿主在组件树顶部 provide 导航服务，并通过 `provideSettingsHost` 声明已渲染共享设置壳；`AgentWorkspace` 据此决定是否需要在独立宿主里渲染自己的 `SettingsDialog`，避免重复设置界面。

## 布局模式

`features/layout` 是唯一布局模式所有者：工作台根提供共享的 `LayoutMode`（`compact | wide`），按视口宽度派生；纯阈值函数 `resolveLayoutMode` 独立可测。设置与脚本编辑器注入同一份模式，不各自监听窗口宽度或另设断点。布局结果写入弹窗根的 `data-settings-layout` / `data-script-layout`，CSS 只消费该属性，不在组件内散写断点：

- `wide`：居中弹窗，左 Navigator、右详情区并排，宽屏 Navigator 根屏右侧派生目录默认页；
- `compact`：`BaseModal` 使用正式的 `presentation="fullscreen"` 契约铺满宿主交付的安全视口，不自行处理系统安全区；Navigator 与详情区使用同一 grid 区域切换显示，隐藏的一侧保持挂载并用 `inert` / `aria-hidden` 隔离，返回时保留 Navigator 的搜索与滚动位置。

页面内部的 `SettingsDetailHeader` 继续由页面自己管理二级详情返回，外壳只管理 Navigator 与设置页面的层级。

## 组件边界

- `SettingsDialog`：弹窗壳、唯一顶部栏、路由解析与焦点交接，并在根节点以 CSS 变量下发宽屏 / compact 布局参数；
- `SettingsNavigator`：固定搜索、目录与搜索结果，搜索逻辑在 `useSettingsSearch`，只消费壳下发的导航变量；
- `SettingsDetail`：独立滚动详情、内容安全区、容器查询、底部 `ModalActions` 与焦点入口，`.settings-detail__content` 是详情内容盒唯一所有者；
- 设置行控件槽位由壳根节点下发 `--settings-control-slot-inline-size`：宽屏保持有限槽位留出右侧间距，compact 占满剩余列让控件右对齐内容安全区；
- `useSettingsJump`：沿用设置项目标登记、等待异步页面与一次性高亮；
- Navigator 与详情滚动均使用 `OverlayScrollArea`，原生滚动条隐藏且滑块只在滚动或拖动时显示，不使用 `scrollbar-gutter: stable`。

## 焦点策略

设置域禁止把搜索框或表单控件作为打开/跳转的自动焦点目标，避免移动端弹出虚拟键盘：

- `BaseModal` 的 `initial-focus="container"` 把初始焦点落在 `.base-modal__surface` 中性容器（`tabindex="-1"` + `autofocus`），不再交给原生 dialog 挑选第一个可聚焦元素；
- `SettingsDialog` 的 compact 屏幕切换与 `SettingsNavigator.focusActive` 只聚焦页面链接或中性容器，不回退到搜索框；
- `useSettingsJump` 只滚动定位 + 高亮，不调用任何 `focus()`；
- `SettingsDetail.focus` 聚焦详情容器而不是滚动视口；设置域内不再有指向输入控件的自动聚焦路径。

## 验证

- 统一 `NavigationService` 覆盖 push / replace / pop / dismiss 与非法快照校验；
- `resolveLayoutMode` 覆盖 compact / wide 阈值；
- 设置弹窗集成测试覆盖 compact 下单屏切换、返回 Navigator 与关闭；
- 命令面板入口测试覆盖深链打开与共享导航关闭语义。
