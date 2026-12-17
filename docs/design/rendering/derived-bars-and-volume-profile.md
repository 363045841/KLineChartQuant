# 派生降噪图表与价格维度市场轮廓（VRVP / SVP / TPO）

## 1. 派生降噪 K 线投影（Heikin-Ashi / Renko / 新价线）

主图蜡烛渲染层（`createCandlePainter`）支持在保留原始 `KLineData[]` 1:1 逻辑索引与时间戳身份的前提下，在绘制准备阶段将输入序列确定性映射为降噪形态（`derivedBars.ts`）：

- **平均 K 线（`heikin-ashi`）**：按标准递推公式平滑开高低收，过滤单根毛刺并凸显趋势连续性。
- **砖形图（`renko`）**：支持显式固定盒高（`boxSize`）或基于稳健 `ATR(14)` 自适应盒高，未跨越整砖阈值时维持当前砖体平台，方向反转遵循双砖突破（2-Box Reversal）。
- **新价线（`line-break`）**：默认按三线突破（3-Line Break）规则追踪最近 `N` 根同向柱极值，仅当收盘价突破前序极值包络时翻转方向。

由于派生序列与原始行情共享同一套槽位中心（`kLineCenters`）和时间戳索引，主图叠加指标（MA / BOLL / VWAP）、正式画线锚点与十字线读数无需维护第二套非线性坐标轴即可保持严格对齐；几何缓存版本（`createProjectionRevision`）显式纳入 `klineShape`，切换形态即刻失效重算。

## 2. 成交量分布与市场轮廓（VRVP / SVP / TPO）

`computeMarketProfileSnapshot`（`components/volumeProfile/impl/marketProfile.ts`）复用 Core 的比例分箱（`binBarToBuckets`）、控制点查找（`findPOCIndex`）与 CME 70% 价值区算法（`computeValueArea`），统一产出：

- **可见范围筹码分布（`vrvp`）** 与 **交易时段波段筹码分布（`svp`）**：基于收盘位置（CLV）拆分每档买卖成交权重，输出 `POC`、`VAH`、`VAL` 及各价格档位体量。
- **时间价格机会（`tpo`）**：将视口时间窗划分为时段字母（`A–Z` / `a–z`）并聚合各价格档位停留字母矩阵。
- **AI Agent 上下文同步**：`ChartAgentController` 在投影选定区间 K 线文本时同步附加当前 70% 价值区摘要（`POC / VAH / VAL`），使模型能够直接结合筹码密集区判断支撑与阻力。
- **Core Scene overlay 层渲染**：`createMarketProfileOverlayLayer`（`engine/renderers/marketProfileOverlay.ts`）作为价格序列的附属 `overlay` 层带，通过公共原语绘制价值区带、档位筹码条、TPO 字母矩阵与 `VAH / VAL / POC` 价签；图层显隐由 `volumeProfileMode` 设置经 `activeRenderers$` 投影。`overlay` 目标带（DOM z 2）固定位于 main 网格线/K 线/指标（z 0）与 drawing（z 1）之上、十字线（z 3）之下，层序由 Scene 唯一决定，Vue 侧不再叠加 DOM 覆盖层或自定义 z-index。
