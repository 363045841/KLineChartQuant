# 设置弹窗响应式导航

## 目标

设置弹窗只有一套组件树、一份路由状态和一套视觉 Token：宽屏显示 Navigator 与详情双栏，compact 视口显示两个全屏单栏页面。移动端不复制页面、不增加 `isMobile` 分支，也不为不同形态维护第二份导航状态。

## 路由与所有权

`components/settings/navigation/types.ts` 定义唯一路由：

```ts
type SettingsRoute =
  | { kind: 'closed' }
  | { kind: 'navigator' }
  | { kind: 'detail'; target: SettingsTarget<SettingsPageId> }
```

`settingsRoute.ts` 只包含纯状态转换，Vue 适配层只在 `useSettingsNavigation` 中持有一个 `shallowRef`。`openRoot` 打开 Navigator，`openDetail` 打开页面或设置项目标，`back` 从详情回到 Navigator、从 Navigator 回到关闭态，`close` 直接关闭。

设置宿主在组件树顶部 provide 导航控制器；`SettingsDialog`、`ApplicationSettings`、`AgentWorkspace` 通过 injection 读写同一份状态，不再通过 `target` prop / `update:target` 事件转发。公共 `openSettings` 的契约仍由 `openSettingsTarget` 映射：省略参数打开根屏，传 `null` 关闭，传目标直接打开详情。

## 布局模式

`useSettingsLayout` 是唯一布局模式所有者，按视口宽度派生 `compact | wide`；纯阈值函数 `resolveSettingsLayout` 独立可测。布局结果写入弹窗根的 `data-settings-layout`，CSS 只消费该属性，不在组件内散写断点：

- `wide`：居中弹窗，左 Navigator、右详情区并排，宽屏 Navigator 根屏右侧派生目录默认页；
- `compact`：`BaseModal` 使用正式的 `presentation="fullscreen"` 契约铺满视口并提供安全区；Navigator 与详情区使用同一 grid 区域切换显示，隐藏的一侧保持挂载并用 `inert` / `aria-hidden` 隔离，返回时保留 Navigator 的搜索与滚动位置。

页面内部的 `SettingsDetailHeader` 继续由页面自己管理二级详情返回，外壳只管理 Navigator 与设置页面的层级。

## 组件边界

- `SettingsDialog`：弹窗壳、唯一顶部栏、路由解析与焦点交接，并在根节点以 CSS 变量下发宽屏 / compact 布局参数；
- `SettingsNavigator`：固定搜索、目录与搜索结果，搜索逻辑在 `useSettingsSearch`，只消费壳下发的导航变量；
- `SettingsDetail`：独立滚动详情、内容安全区、容器查询、底部 `ModalActions` 与焦点入口，`.settings-detail__content` 是详情内容盒唯一所有者；
- 设置行控件槽位由壳根节点下发 `--settings-control-slot-inline-size`：宽屏保持有限槽位留出右侧间距，compact 占满剩余列让控件右对齐内容安全区；
- `useSettingsJump`：沿用设置项目标登记、等待异步页面与一次性高亮；
- Navigator 与详情滚动均使用 `OverlayScrollArea`，原生滚动条隐藏且滑块只在滚动或拖动时显示，不使用 `scrollbar-gutter: stable`。

## 验证

- `settingsRoute` 纯逻辑表驱动覆盖 detail → navigator → closed 返回链；
- `resolveSettingsLayout` 覆盖 compact / wide 阈值；
- 设置弹窗集成测试覆盖 compact 下单屏切换、返回 Navigator 与关闭；
- 命令面板入口测试覆盖深链打开与共享导航关闭语义。
