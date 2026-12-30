# Pane 内容区与图例叠加

图例是叠加在图表上的 DOM 浮层，使用半透明 `legendBackground`（画布色 + 80% 不透明），不占用价格坐标或内容区裁剪空间；Pane 的价格坐标系只消费配置的视觉留白 `yPaddingPx`。

## 内容区

```
yPaddingPx（图表配置）
      ↓
ChartPaneLayout.layoutPanes → Pane.setContentInsets(yPaddingPx, yPaddingPx)
      ↓
PriceScale 私有 padding → priceToY / yToPrice / 刻度
      ↓
蜡烛、指标、刻度、十字线、命中测试自动跟随
```

- 只有 `ChartPaneLayout.layoutPanes` 写内容区内缩，其他模块不写 padding。主图与副图使用同一规则，不需要图例高度回写给布局。
- `PriceScale` 内部持有 padding，对外只暴露 `getContentTop()` / `getContentBottom()` / `getContentHeight()`；消费方不自行计算 `height - top - bottom`。
- 渲染器通过 `priceToY` 绘制价格；需要贴边的刻度、marker、十字线夹取读取内容区边界。
- 网格与数据层裁切按 Pane 边界处理：Scene 对 `content`、`drawing` role 应用 Pane 矩形 `clip`（`paneClip = { x: 0, y: 0, width: bounds.width, height: bounds.height }`），`overlay` 不裁；网格层属于 `content` 但只受 Pane 边界约束，不按价格内容区裁切。GPU 直出路径使用同一 clip 参数，Canvas 路径使用 `ctx.clip`。

## 图例几何与投影

`engine/legend/impl/legendGeometry.ts` 是图例行几何唯一来源：行盒高度 24px、行内默认间距 10px、读数间距 2.5px、参数间距 4px、紧凑断点宽度 400px、收起控件高度 16px。`legendRowTop(paneTop, index) = paneTop + PANE_HEADER_INSET_PX(12) - 半行距 + index * 24`；`legendRow.ts` 据此统一构造主图行情行、指标行、副图标题行与自定义行，`x = 12`、`maxWidth = paneWidth - 12`、`height = 24`，DOM 直接使用该坐标。

图例在帧末投影（`ChartRenderer.renderPanes` → `projectLegendFrame`），DOM renderer 只做节点复用与差量写入。收起状态属于图例领域（`LegendManager.mainCollapsed`），只影响默认 DOM 行的显隐；主图没有指标行或未选品种时不允许收起。`PANE_HEADER_INSET_PX` 同时是图例标题与右上角操作控件的共享内边距。
