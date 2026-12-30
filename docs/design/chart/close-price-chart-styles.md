# 周期线形图与面积图

`settings.klineShape` 支持 `line` 与 `area`，工具栏形态菜单、设置定义与布局持久化共用同一份选项定义。

两种形态从原周期数据取 `close`，保留时间槽位、缩放、指标与交互能力。`paintCloseSeries`（`engine/renderers/closeSeries/impl/paintCloseSeries.ts`）按有效收盘价顺序连线，缺值或非有限价格处断开；面积图在同一条线下向 `axis.getContentBottom()` 渐变填充（`opacity: 0.4`，从内容区顶部向底部淡出），不以零价或昨收切分，也不叠加分时均价。线与面积都使用主题 `timeSharePriceLine` 颜色，面积是同一路径的填充而非另一套坐标系。

自动价格范围与极值标记对这两种形态使用 `close`（`ChartRenderer` 将 `closeOnly` 传给模式的范围计算）；主图指标范围仍按 `all` 口径合并，面积填充底边不参与自动范围。绘制通过公共 `stroke`/`fill` 原语进入 Scene，共用 Canvas2D、WebGL 与 WebGPU 后端。
