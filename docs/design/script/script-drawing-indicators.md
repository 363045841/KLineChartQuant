# Script 绘图指标统一输出

VP（`pvp` / `svp`）、Structure、Zones 由内置 Script 源码（`packages/script/scripts/`）声明输入与绘图，不保留 Core 专用计算器、状态或渲染器；脚本目录由生成器自动发现，不手工维护第二份指标清单或参数默认值。

- 计算经定义端口委派到 Script 服务，不保留专用计算 Worker、`computeKey` 映射或降级分支；主题色与 POC/分布颜色由脚本输入或共享库内的颜色 token 管理，不存在 Core 侧颜色覆盖入口。通用 Alert 快照可由外部显式提供成交量分布数据，Chart 不写入无来源的 VP 占位字段。
- 共享库 `volumeProfile`（`packages/script/scripts/libraries/volume-profile.ts`）集中实现分箱、POC/VAH/VAL 与分期演进；PVP/SVP 通过 `request.securityLowerTf` 读低周期明细并按周期/交易日/时段切分，使用 `box`/`line`/`label` 输出，不读取视口像素坐标。
- Box 直接创建公共 `rectangle` DrawingObject，Label 创建公共单锚点文字对象；二者通过既有 `drawings` 输出、时间线投影、指标归属和绘图渲染链路。坐标校验与数量限额（`maxBoxesCount` / `maxLinesCount` / `maxLabelsCount`）在公共 drawing API 声明，QuickJS 与原生后端加载同一实现。
- Box 使用 Pine 创建参数顺序，支持 bar 索引与时间坐标、边框样式、填充、延伸与文字；Label 第一版只公开价格纵向位置与 `style_none`，未支持的 Pine 样式在参数校验处显式拒绝而非静默降级；文字尺寸使用逻辑像素。指标绘图对象带 `ownerId`，不进入用户手绘文档、选中、撤销历史或布局存档。
- 成交量分布语义：按 K 线高低价区间重叠比例把成交量分摊到价格分箱；默认以最高量分箱为 POC，再按相邻较大量向两侧扩展价值区；柱宽以 bar 数或逻辑像素表达，末根由 `barstate.isLast` 判定。
- Structure 使用 `ta.pivothigh` / `ta.pivotlow` 确认摆动点，首次穿越未突破摆点产生 BOS，反向首次突破产生 CHoCH。Zones 使用三根 K 线缺口识别 FVG，并用突破前最近的反向蜡烛识别 Order Block；区域形成后跟踪右边界，远端被填补或穿越后按配置冻结或删除。
