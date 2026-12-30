# 图例收起入口的显示条件

主图图例整块展开与收起按钮是否显示由 Core `LegendManager.canCollapse()` 与每帧投影决定：只有已选择主品种（`hasPrimarySymbol()`）且主图存在指标行时 `canCollapse` 为真；未选择品种或主图没有指标行时按钮整体隐藏。DOM renderer 不直接查询 `dataManager.symbols`，只消费帧上的 `canCollapse` 与 `mainCollapsed`。

按钮的 `display:flex` 会覆盖浏览器对 `hidden` 的默认样式，因此显式使用 `.klc-legend-collapse[hidden] { display:none; }` 确保按钮整体隐藏。点击按钮只调用 `LegendManager.setMainCollapsed`，下一帧由 Core 发布新的 `mainCollapsed` 与 `canCollapse`；主图指标全部移除时 Core 自动回到展开态。

收起态只作用于主图已发布行；副图标题行与自定义 `#legend` 插槽保持原有显示。收起按钮定位、指标数量显示与行隐藏规则见 [DOM 图例与指标悬浮工具条](dom-legend-toolbar.md)，收起状态契约见 [统一图例管理](legend-manager.md)。
