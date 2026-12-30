# 派生降噪 K 线与价格维度市场轮廓（VRVP / SVP / TPO）

## 1. 派生降噪 K 线投影

主图蜡烛渲染层（`createCandlePainter`）在保留原始 `KLineData[]` 逻辑索引与时间戳身份的前提下，于绘制准备阶段把输入序列确定性映射为降噪形态（`engine/renderers/derivedBars.ts`）：

- **平均 K 线（`heikin-ashi`）**：按递推公式平滑开高低收，过滤单根毛刺。
- **砖形图（`renko`）**：支持固定盒高 `boxSize` 或基于稳健 `ATR(14)` 自适应盒高；未跨越整砖阈值时维持当前砖体，方向反转遵循双砖突破。
- **新价线（`line-break`）**：按 N 线突破（默认 3 线）追踪最近同向柱极值，仅当收盘价突破极值包络时翻转方向。

派生序列与原始行情共用同一套槽位中心（`kLineCenters`）与时间戳索引，主图叠加指标（MA / BOLL / VWAP 等）、正式画线锚点与十字线读数无需第二套非线性坐标轴即可对齐；蜡烛投影版本通过 `createProjectionRevision` 纳入 `klineShape`、数据版本、视图、缩放级别与颜色合并条件，切换形态立即失效重算。

## 2. 成交量分布与市场轮廓（VRVP / SVP / TPO）

`computeMarketProfileSnapshot`（`components/volumeProfile/impl/marketProfile.ts`）复用核心分箱（`binBarToBuckets`）、控制点查找（`findPOCIndex`）与 CME 70% 价值区算法（`computeValueArea`），统一产出：

- **可见范围筹码分布（`vrvp`）** 与 **交易时段波段筹码分布（`svp`）**：基于收盘位置（CLV）拆分每档买卖成交权重，输出 `POC`、`VAH`、`VAL` 与各档体量。
- **时间价格机会（`tpo`）**：把视口时间窗划分为时段字母（`A–Z` / `a–z`）并聚合各档停留字母矩阵。
- **AI Agent 上下文同步**：Agent 图表上下文源在投影选定区间 K 线文本时同步附带当前 70% 价值区摘要（`POC / VAH / VAL`），与图表渲染共享同一快照口径。
- **Core Scene overlay 层渲染**：`createMarketProfileOverlayLayer`（`engine/renderers/marketProfileOverlay.ts`）是价格序列的附属 `overlay` 层带，通过公共原语绘制价值区带、档位筹码条、TPO 字母矩阵与 `VAH / VAL / POC` 价签；仅在 K 线视图且 `volumeProfileMode` 非 `off` 时由 `activeRenderers$` 启用。`overlay` 层带在 `SCENE_TARGET_Z` 中位于 main（0）与 drawing（1）之上、十字线（z-index 3）之下；层序完全由 Scene 决定，Vue 侧不叠加 DOM 覆盖层或自定义 z-index。
