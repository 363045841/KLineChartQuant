# 跨市场标的筛选器无头契约与正交矩形树图热力图

## 1. 无头批量筛选与热力图树契约（`@363045841yyt/klinechart-core/market-data`）

筛选器模块（`data/screener`）与单品种 K 线序列读取解耦，围绕 `MarketScreenerSource` 定义统一的查询与板块聚合模型：

- **`ScreenerRow` 与标准路由身份**：每条筛选行内嵌完整 `InstrumentDescriptor`（携带 `id`、`source`、`exchange`、`marketModelId`、`providerRef` 与 `capabilities`），点击任意筛选行或树图色块可直接传入 `switchChartSymbol` / `setPrimaryMarket` 秒切主图，不产生额外的 `/instruments/search` 探测往返。
- **批量 HTTP 水合与离线降级**：`createScannerHttpScreenerSource` 使用单次 CORS-simple 批量请求拉取资产池最新价、涨跌幅、成交额、`RSI(14)`、`SMA20` 与相对量比并原子合并；当连接器未声明筛选接口或处于受限离线环境时，自动无感回退至 `createInMemoryScreenerSource`，不影响单品种 K 线与自选股主链路。
- **板块热力图树（`MarketHeatmapTree`）**：`buildMarketHeatmapTree` 按行业板块聚合市值/流动性权重（`weight`）与加权涨跌幅（`avgChangePct`），输出标准层级节点供任意前端树图布局引擎消费。

## 2. Vue 筛选器抽屉与 `d3-hierarchy` 树图（`packages/vue`）

- **`useMarketScreener` 与 `MarketScreenerDrawer.vue`**：
  - 表格态支持沪深（`CN`）、加密现货（`BINANCE_SPOT`）、美股（`US`）三类资产池、多因子预设（放量异动 / RSI 超卖 / 均线多头 / 强势领涨）、列排序、指针驻留期间行序锁定防跳动，以及 `75ms` 悬停预取（`queryBars`）。
  - 热力图态通过 `d3-hierarchy`（`treemapSquarify`）实时计算二维面积嵌套矩形，结合七阶连续涨跌色阶与五档面积自适应细节层级（`xl / lg / md / sm / dot`）展示品牌图标、代码与涨跌幅。
