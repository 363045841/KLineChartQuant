# 放大镜

本文规定 `magnifier` 的数据链路、几何绘制、放置手势与选中态周期控件；主图序列与蜡烛渲染不参与框内内容。

## 数据链路

- 形状用 `dataQuery(drawing, frame)` 声明窗口：两个锚点的逻辑索引（`min/max` 夹到当前数据范围）定位图表 K 线，窗口右端延伸到右锚点所在 K 线的结束（`to = rightTimestamp + chartBarMs`）。
- 只有正式用户图元帧投影（非会话预览/放置）读取 `projection.data`；命中与价格范围路径没有数据输入，形状只输出锚点矩形/边框。
- 更细周期候选来自 `MarketDataService.supportedBarPeriods`（源级与品种级交集）；绘图不维护周期列表。解析规则：显式周期必须命中候选，否则按自动处理；`auto` 在可用档位里取不超过图表周期四分之一的最粗一档，若没有满足四分之一阈值的档位则取可用最细档位；无候选时返回 `null`。
- 窗口未覆盖时 `DrawingSeriesReader` 通过共享 `BarsSeries` 只发起一次 `readRange(from, to)`；已加载数据在共享 buffer 中，几何每帧使用 `sliceRange` 现场切片，不保存结果副本；读请求带加载/错误信号，任一变化只使绘图层失效。
- 状态只有 `loading / ready / empty / unavailable`；`unavailable` 原因包括 `none-lower`（没有更细周期）、`too-wide`（超过 `DRAWING_SERIES_MAX_BARS = 5000` 根）、`fetch-failed`；每种状态在框内有明确提示，框过小时省略提示文字。

## 几何

- 子 bar 落在父 K 线格内：父格以 `xOf(parent)` 为中心、格宽取相邻槽距；子 bar 按时间在格内线性落点。
- 价格直接用 `yOf(price)`，框上下沿即价格窗口；整根落在框外的柱丢弃，跨界柱裁剪。
- 子 bar 窄于 1 像素时按整数列合并为高低柱，输出柱数不超过框宽；涨跌实体色取 `params.upColor` / `params.downColor`（默认主题 `candleUpBody` / `candleDownBody`）。
- 输出顺序：不透明背景 → 细周期柱 → 边框 → 选中态周期 chip；边框最后输出压在所有内容上。主序列是 `candlestick / hollow-candlestick / ohlc-bar / high-low` 时逐一镜像；折线、面积与足迹模式按蜡烛绘制，因为放大镜展示更细 OHLC 结构。
- 背景必须不透明（默认 `@token:chartBackground`），否则原蜡烛会透出与细 K 线叠加；样式与参数颜色在帧投影与命中两个入口共用统一颜色解析边界。

## 放置与控件

- `placement: 'drag'`：按下记起点，移动只画虚线框，抬起位移超过 4px 才创建；纯点击取消并保留当前工具。注册表在注册期校验 `drag` 必须恰好两个输入锚点。
- 放置预览的投影带 `preview`，形状不读数据、不铺背景，只输出四条虚线段。
- 选中时在框内左下角输出固定尺寸周期 chip（46×17，间距 4），并把同一矩形作为 `controls` 交给命中层；未选中不输出。`DrawingInteractionController.getControlTarget()` 只对选中图元检查控件，宿主用该矩形锚定周期菜单。
- 菜单选项来自控制器投影后的 `params.timeframe` 设置声明（自动档位加数据源支持的更细档位）；没有可用档位时字段被移除、chip 不画。选择写回 `applyDrawingSettings`，与设置面板共用路径。

## 不做

- 不在 painter 里边画边取数；取数只有帧投影一个副作用点。
- 不迁移旧放大镜数据；旧快照不进入当前文档基线。
