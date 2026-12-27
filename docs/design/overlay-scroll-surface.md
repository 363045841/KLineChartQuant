# 浮层滚动表面：职责分离

## 背景

浮层类组件（`MenuSurface`、`BasePopover`、`AnchoredDialog`）通过原生 Popover API 进入 top layer，
并且曾把 `popover-surface--scroll` 直接挂在作为 `[popover]` 根元素的面上，由根元素自身滚动。
Chromium 对 top layer 的 `[popover]` 根元素滚动条不套用全局 `::-webkit-scrollbar*` 规则，
表现为出现带上下箭头的系统原生滚动条，与全局 `scrollbar.css` 的无箭头细滚动条样式分叉。

## 约定

- **popover 根元素只负责几何与定位**：`popover-surface--scroll` 设置 flex 纵向布局与 `overflow: hidden`，
  根元素永远不承担滚动。
- **内部 `.popover-scroll-body` 负责滚动**：`min-height: 0; overflow-x: hidden; overflow-y: auto`。
  它是普通子元素，直接复用全局 `scrollbar.css`：无箭头、8px 细滚动条、滚动时由 auto-hide 控制器显示滑块。
- **组件不写本地 scrollbar 样式**：原生滚动条外观统一归 `styles/scrollbar.css`；
  `OverlayScrollArea` 只用于确实需要自绘滑轨的区域，不与浮层原生滚动混用。
- 菜单的行悬停/焦点底色由 CSS `:hover` / `:focus-within` 直接承担，不使用 JS 测量像素宽度的高亮块，
  宽度和换行完全由浏览器布局决定。

## 涉及组件

| 组件 | 根元素 | 滚动体 |
| --- | --- | --- |
| `MenuSurface.vue` | `.drop-menu__panel.popover-surface--scroll` | `.drop-menu__items.popover-scroll-body` |
| `BasePopover.vue` | `.base-popover.popover-surface--scroll` | `.base-popover__body.popover-scroll-body` |
| `AnchoredDialog.vue` | `.anchored-dialog.popover-surface--scroll` | `.anchored-dialog__body.popover-scroll-body` |
