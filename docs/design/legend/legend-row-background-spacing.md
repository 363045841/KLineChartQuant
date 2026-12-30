# 图例行背景左右留白

图例行的半透明背景随内容宽度伸展，左右统一使用 `4px` 内边距，避免背景右边缘紧贴最后一段文字。

DOM renderer 用 `.klc-legend-row { margin-left: -4px; padding-inline: 4px; box-sizing: border-box; }` 表达对称留白：文字起点保持原有坐标，行盒内边距计入现有最大宽度约束，背景向左延伸 4px 与文字左侧对齐。行高、间距与最大宽度由 Core 行投影提供，见 [统一图例管理](legend-manager.md)。
