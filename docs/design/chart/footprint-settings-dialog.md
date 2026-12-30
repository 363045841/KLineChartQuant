# 足迹图设置

足迹图参数在 `DEFAULT_SETTINGS` 中归入 `footprint` 分组，由统一设置窗口的「足迹图」页承载。参数键、默认值与持久化结构来自同一份设置定义（`foundation/config/chartSettings.ts`），默认值引用 `FOOTPRINT_DEFAULT_PARAMS`。

- 工具栏形态选择框处于 `klineShape === 'footprint'` 时在右侧显示齿轮按钮；`TopToolbar` 只发出 `footprintSettings` 事件，`KLineChart` 将其导航到统一设置窗口的 `footprint` 页（`openSettings({ page: 'footprint' })` 或导航服务 `push`）。
- 页面字段分为行数（分行方式、振幅周期、目标行数、固定跳数）、数值（不平衡倍数、口径）与显示（文本模式）三组，显隐规则与设置定义共用。
- 字段修改与「重置本页」都直接形成设置 patch 并立即提交到控制器，不保存弹窗草稿，也没有确认或取消动作；通过设置窗口的关闭/返回退出。
