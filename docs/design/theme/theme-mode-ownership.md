# 明暗模式所有权与共享控件

## 背景

工作区需要把外观偏好持久化到 localStorage，并在同源窗口之间同步；独立图表则需要继续以控制器设置 `settings.theme` 为偏好来源。此前工作区通过 `themeMode` prop 和菜单事件把偏好下发给标签栏与工作区内容，设置弹窗无法直接修改真正的外观光所有者；如果只在设置页写控制器设置，工作区同步逻辑又会把它覆盖回标签栏的值。

## 设计

- `composables/theme/useThemeMode.ts` 定义唯一 `ThemeModeContext` 契约：只读的 `mode` 与显式动作 `setMode(mode)`。`useThemeMode()` 是必需注入，缺失时直接抛错，消费组件不做兼容分支或静默降级。
- `workspace/impl/provideWorkspaceAppearance.ts` 的 `provideWorkspaceAppearance()` 是工作区组合根的唯一所有者：读写 localStorage、监听 `storage` 事件并把上下文 provide 给整个子树。
- 独立 `KLineChart` 在组合根没有发现工作区所有者时，把控制器 `settings.theme` 接到同一契约；写入走既有 `handleSettingsChange` -> `updateSettingsFacade` 链路。工作区内的 `KLineChart` 复用宿主所有者，不再创建第二份状态。
- `WorkspaceTabBar`、`WorkspaceMenu`、`WorkspaceContent` 不再接收或转发 `themeMode`。工作区内容从注入契约取得当前偏好，用于新建标签的初始设置和所有控制器的主题同步；菜单与设置主题页共用 `components/theme/ThemeModeControl.vue`，直接消费同一契约。
- `ChartThemeSettings.vue` 的主题页新增“外观 / 明暗模式”行，目录在 `settingsCatalog.ts` 中暴露同一个可搜索项；三档取值与文案来自 Core `chartSettings.ts` 的 `THEME_MODE_OPTIONS`，默认值来自 `DEFAULT_THEME_MODE`。
- 图表仍然输出 `theme-change` 表示当前生效的亮/暗主题；它与用户偏好（自动/浅色/深色）是两个不同语义，不与外观所有者混淆。

## 验证

- `provideWorkspaceAppearance.test.ts` 覆盖默认值、持久化与 `storage` 同步。
- `ChartThemeSettings.test.ts` 覆盖三档模式展示与写入注入所有者。
- `useThemeMode.test.ts` 覆盖缺少提供者时显式失败。
- 原有工作区、设置导航与图表测试继续通过类型检查与 Vitest；外观控件与设置页样式由设置域 lint 检查。
