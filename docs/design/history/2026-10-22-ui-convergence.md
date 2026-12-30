# 共享界面控件基线（2026-10-22）

> 状态：历史决策记录。本文件记录 2026-10-22 统一的共享控件视觉与焦点基线，规则仍作为当前基线由 Vue 公共控件样式实现；当前实现与 Token 以源码为准。

## 决策

- 布局名称、绘图模板、图表设置与 Agent 字段等共享表单消费同一份表单控件样式与 Token。文本输入框、文本域只保留静止态边框，聚焦时不新增焦点环也不改变边框色，仅由光标提示焦点，并统一关闭原生 outline；错误态保持持续的 danger 边框。文本域保留内容自增高与内部滚动，沿用同一焦点规则。
- 非文本控件（按钮、开关、导航行、拖拽把手）继续保留键盘 `focus-visible` 焦点环，开关使用界面焦点 Token。按钮与开关遵守 `prefers-reduced-motion`；共享 hover 底色只在 `(hover: hover) and (pointer: fine)` 下生效；展开状态的触发器保留 active 底色。
- 聚焦反馈按控件所在位置区分，不采用一个全局处理：自有边框且原本没有提示的字段聚焦时把该边框提亮到 `--klc-color-ui-border-strong`，不额外加环或新外框；共享弹窗搜索条提亮其上下横线，Agent 连接下划线字段提亮底线，行情端点框与 Agent 模型搜索框提亮边框，普通弹窗字段聚焦保持原样。复合搜索字段、Agent 输入器与消息编辑器保持无边框输入，输入器/消息编辑器外层组也不画边框，使聚焦态与空闲态一致；弹窗搜索条共用同一组件并只提亮已有横线。脚本面板分隔条保留可见键盘焦点指示。
- 所有弹窗共用动态视口高度上限（`dvh`），覆盖横屏手机与浏览器工具栏变化；可滚动正文为头尾让出空间；长标题在可用头部列内截断。窄宽度下尾部布局与截图操作最多占半行并独立滚动，保留可用的品种控制区。

## 当前承载位置

- 共享表单样式：`packages/vue/src/components/common/form/form-control.css`、`BaseInput.vue`、`BaseTextarea.vue`、`SearchField.vue`。
- 共享按钮/触发器样式：`packages/vue/src/components/common/menu/control-button.css`、`BaseButton.vue`。
- 弹窗尺寸与头尾布局：`packages/vue/src/components/common/dialog/BaseModal.vue`、`NavigatorDialog.vue`。
- 颜色、间距、动效 Token：`packages/core/src/foundation/tokens` 生成的 `--klc-*` 变量；本基线不改变图表数据、持久化或 Agent 执行行为。

验证方式是在真实浏览器计算样式与键盘交互中核对上述边界，并配合 `BaseModal` 与公共工具栏单测。
