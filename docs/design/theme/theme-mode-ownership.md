# 明暗模式所有权与共享控件

## 所有权

- `packages/vue/src/composables/theme/useThemeMode.ts` 定义唯一的 `ThemeModeContext` 契约：只读的 `mode` 与显式动作 `setMode(mode)`。`useThemeMode()` 是必需注入，缺失时直接抛错，消费组件不做兼容分支或静默降级。
- `packages/vue/src/workspace/impl/provideWorkspaceAppearance.ts` 的 `provideWorkspaceAppearance()` 是工作区组合根的唯一所有者：按 scoped persistence key 读写 localStorage、监听 `storage` 事件同源同步，并把上下文 provide 给整个子树。
- 独立 `KLineChart` 在组合根没有发现工作区所有者时，把控制器 `settings.theme` 接到同一契约（`provideThemeMode`）；写入走既有 `handleSettingsChange` → `updateSettingsFacade` 链路。工作区内的 `KLineChart` 复用宿主所有者，不创建第二份状态。
- `WorkspaceTabBar`、`WorkspaceMenu`、`WorkspaceContent` 不接收或转发 `themeMode`。工作区内容从注入契约取得当前偏好，用于新建标签的初始设置和所有控制器的主题同步；菜单与设置主题页共用 `components/theme/ThemeModeControl.vue`，直接消费同一契约。
- `ChartThemeSettings.vue` 的主题页包含“外观 / 明暗模式”行，`settingsCatalog.ts` 通过 `DEFAULT_SETTINGS` 的同一份 theme 声明暴露可搜索项；三档取值与文案来自 Core `chartSettings.ts` 的 `THEME_MODE_OPTIONS`，默认值来自 `DEFAULT_THEME_MODE`（`dark`）。
- `KLineChart` 仍输出 `theme-change` 表示当前生效的亮/暗主题；生效主题（`controller.theme`）与用户偏好（`auto/light/dark`）是两个语义，不与外观所有者混淆。`useChartTheme` 监听 `settings.theme === 'auto'` 并订阅 `prefers-color-scheme`，调用 `controller.setSystemTheme(...)`。

## 验证

- `provideWorkspaceAppearance.test.ts` 覆盖默认值、持久化与 `storage` 同步。
- `ChartThemeSettings.test.ts` 覆盖三档模式展示与写入注入所有者。
- `useThemeMode.test.ts` 覆盖缺少提供者时显式失败。
- 工作区、设置导航与图表测试继续通过类型检查与 Vitest；外观控件与设置页样式由设置域 lint 检查。
