# 浮层滚动表面：职责分离

本文规定进入 top layer 的浮层组件如何组织滚动容器与滚动条外观，不覆盖 `OverlayScrollArea` 的完整交互 API。

## 原生 popover 表面

`MenuSurface`、`BasePopover`、`AnchoredDialog` 通过原生 Popover API 进入 top layer。Chromium 对 top layer 的 `[popover]` 根元素滚动条不套用全局 `::-webkit-scrollbar*` 规则，因此 popover 根元素只负责几何与定位：

- `popover-surface--scroll` 设置 flex 纵向布局与 `overflow: hidden`，根元素永远不承担滚动。
- 内部 `.popover-scroll-body` 负责滚动（`min-height: 0; overflow-x: hidden; overflow-y: auto`），作为普通子元素复用全局 `styles/scrollbar.css`：8px 细滚动条、无箭头，静息时透明，滚动时由 `installScrollbarAutoHide` 添加 `klc-scrollbar-active` 显示滑块。
- 组件不写本地原生 scrollbar 样式；原生滚动条外观统一归 `styles/scrollbar.css`。

| 组件 | 根元素 | 滚动体 |
| --- | --- | --- |
| `MenuSurface.vue` | `.drop-menu__panel.popover-surface.popover-surface--scroll.klc-overlay` | `.drop-menu__items.popover-scroll-body` |
| `BasePopover.vue` | `.base-popover.popover-surface.popover-surface--scroll.klc-overlay` | `.base-popover__body.popover-scroll-body` |
| `AnchoredDialog.vue` | `.anchored-dialog.popover-surface.popover-surface--scroll.klc-overlay` | `.anchored-dialog__body.popover-scroll-body` |

## 自绘滑块区域

`OverlayScrollArea` 是另一条滚动外观路径：内部原生 viewport 仍由 `scrollTop` 唯一持有滚动位置，但隐藏原生滚动条，使用绝对定位的 rail/thumb 自绘滑块并处理指针拖动。它用于弹窗/导航面板/脚本输出等需要覆盖式滑块的区域（如 `ModalScrollArea`、`NavigatorPanel`、`NavigatorDetail`、`ScriptEditorPanels`），不要与 popover 内部的 `.popover-scroll-body` 原生滚动混用。

## 菜单交互样式

菜单行的悬停/焦点底色由 CSS `:hover` / `:focus-within` 直接承担，不使用 JS 测量像素宽度的高亮块，宽度和换行完全由浏览器布局决定。
