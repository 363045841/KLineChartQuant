# 放大镜：契约决策

## 目的

`magnifier` 在一个由两个角锚点定义的矩形内，按真实时间/价格位置重画同一段行情的更细周期 K 线。主图序列与蜡烛渲染不参与：框内是一层不透明背景之上的新内容，框外完全不变。本文记录它的数据链路、几何、放置手势与选中态控件。

## 数据链路

- 形状用 `dataQuery(drawing, frame)` 声明窗口：两个锚点的逻辑下标定位图表 K 线，窗口右端延伸到最后一根的结束。
- 帧投影只在**正式用户图元**这一遍读取窗口；会话覆盖与放置预览不发起取数。
- 可用的更细周期来自数据源能力查询 `MarketDataService.supportedBarPeriods`（源级与品种级声明取交集）；绘图不维护周期列表。`auto` 在可用档位里取不超过图表周期四分之一的最粗一档，显式档位不在可用列表时同样按自动解析。
- 窗口未覆盖时用 `BarsSeries.readRange(from, to)` 补一次历史；同一窗口只发起一次。已加载数据只在共享 buffer 里，几何每帧用 `BarsSeries.sliceRange(from, to)` 现场切片，不保存结果副本。
- 状态只有 `loading / ready / empty / unavailable`；失败、空数据、窗口过大、没有可用档位都有明确出口。
- 命中与价格范围路径没有数据输入，形状只输出锚点矩形。

## 几何

- 两根子 bar 落在父 K 线格内：父格以 `xOf(parent)` 为中心，格宽取相邻槽距；子 bar 按时间在格内线性落点。
- 价格直接使用 `yOf(price)`，框的上下沿就是价格窗口；整根落在框外的柱直接丢弃，跨界的柱裁剪。
- 子 bar 窄于 1 像素时按整数列合并成一根高低柱，输出原语数不超过框宽。
- 输出顺序：不透明背景 → 细 K 线 → 边框 → chip；边框最后输出，保证压在 K 线上。
- 主序列是 `candlestick / hollow-candlestick / ohlc-bar / high-low` 时逐一镜像；折线、面积与足迹画蜡烛，因为放大镜的信息是更细的 OHLC 结构。

## 放置与预览

- `placement: 'drag'`：按下记起点，移动只画虚线框，抬起且位移超过 4px 才创建；纯点击取消并保留当前工具。
- 放置预览的投影带 `preview`，形状不读数据、不铺背景，只输出四条虚线段。
- 注册表在注册期校验：`drag` 必须恰好两个输入锚点。

## 选中态控件

- 选中时在框内左下角输出固定尺寸的周期 chip，并把同一份矩形作为 `controls` 交给命中层；未选中时不输出。
- `DrawingInteractionController.getControlTarget()` 只对选中图元检查控件；宿主用该矩形锚定周期菜单。
- 菜单选项来自控制器投影后的 `params.timeframe` 设置声明：自动档位加数据源支持的更细档位；没有可用档位时移除该字段、也不画 chip。选择写回 `applyDrawingSettings`，与设置面板同一条写回路径。

## 颜色与主题

- 默认样式：描边 `@token:foreground`、背景 `@token:chartBackground`、文字 `@token:text.secondary`；涨跌色 `@token:candleUpBody` / `@token:candleDownBody`。
- 背景必须不透明，否则原蜡烛会透出与细 K 线叠加。
- 样式与参数颜色在帧投影和命中检测两个入口共用 `resolveDrawingColors`：几何允许对颜色做 alpha 合成，因此任何调用几何的路径都必须先解析 Token/别名。

## 不做

- 不复刻 Vela 在 painter 里边画边取数；取数只有帧投影一个副作用点。
- 不做框内可点的周期下拉 chip 之外的交互控件；视频率入口仍在设置面板与 chip 菜单。
- 不迁移旧放大镜数据：`LAYOUT_DOCUMENT_VERSION` 仍为 8，该版本未发布。
