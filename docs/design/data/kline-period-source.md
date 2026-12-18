# 时间周期契约：规范标识、统一解析与数据源能力声明

## 契约

周期不再是封闭枚举，而是**规范字符串标识**，其语义只在 `packages/plot-contracts/src/klinePeriod.ts` 解释一次：

- 裸正整数：分钟（`1`、`10`、`60`、`240`）。
- 数量 + 单位：`S` 秒、`D` 日、`W` 周、`M` 日历月，数量 1 时省略（`S`、`D`、`W`、`M`、`3M`、`12M`）。
- 规范写法唯一：`1440`、`7D`、`1D`、`1M`、`4h` 等非规范写法一律拒绝，不做别名归一。
- 标准 11 档只保留为 `KLinePeriod` 可读常量别名，不是取值白名单。

唯一入口：

- `parseKLinePeriod(value)`：别名、输入与语义校验一次完成，返回固定时长（精确秒数）或日历月（名义秒数）的解析结果；非法写法显式抛出 `TypeError`。
- `compareKLinePeriod(a, b)`：粗细分级的唯一比较器；固定时长按精确秒数，日历月按名义月长，名义值相同时固定时长在前。
- `klinePeriodSeconds()`、`formatKLinePeriod()` 与 `isIntraday/Minute/DailyKLinePeriod()` 均从解析结果派生。调用方不得再维护周期字面量表、排名表、分类集合或标签表。
- `timeframeSeconds()` 仅保留为脚本时间 API 的适配，内部委托 `parseKLinePeriod()`。

## 数据源能力声明与注册

- 协议 schema 的 `KLinePeriod` 是带规范写法的字符串，不再是枚举；`capabilities.bars.periods` 由连接器在 probe（源级）与 catalog（品种级）中自由声明，每个源可声明任意规范周期集合。
- 跨语言 DTO 仍由 `protocol/v2/protocol.schema.json` 生成（TS / Go / Python）；生成守卫负责写法形状校验，协议 Provider 映射时调用 `parseKLinePeriod()` 归一并拒绝非规范值。
- 可用周期唯一事实入口是 `MarketDataService.supportedBarPeriods(spec)`：对源级与品种级声明取交集，再按当前复权校验。UI、副图、范围预置、参数面板、Agent、脚本宿主均走这条查询或等价的 `supportedBarPeriods()` 纯函数，不再直接读取 `periods` 数组做业务判断。
- 连接器的能力声明必须由其「规范周期 → 厂商参数」翻译表派生（或启动时双向覆盖校验），禁止声明与请求映射各写一份。

## 消费方

| 消费方 | 实现 |
| --- | --- |
| 划分粗细 / 可见性 / 自动明细 | `compareKLinePeriod` 与注入的能力集合，不使用下标或全局清单 |
| 时间轴与指标范围分类 | `isIntradayKLinePeriod` 等派生函数，不维护分类集合 |
| 指标周期可见性 | `parseKLinePeriod` 解析单位与数量，非法周期显式拒绝 |
| Agent 与 HTTP 入口 | 校验规范写法；请求路由按能力声明校验 |
| 参数面板 `input.timeframe` | `periodInput` 显式声明 `capability`（宿主当前品种能力解析）或 `explicit`（脚本选项）；宿主统一解析成生效选项 |
| 工具栏与范围预置 | 菜单项来自 `supportedBarPeriods` + 数据视图 + 收藏并集，按 `compareKLinePeriod` 排序，标签由 `formatKLinePeriod` 派生 |
| 脚本 API | `input.timeframe` / `detailTimeframe` 与 `request.security*` 接受 `KLinePeriod` 字符串；`auto` 作为独立虚拟值显式处理 |

## 非目标

不在客户端做周期聚合；连接器未声明的周期不可选，请求时显式失败，不做静默回退到相邻周期。

## 迁移

旧描述性周期值仍只由 `legacyPeriods.ts` 在持久化读取边界迁移为规范值，迁移后不得再出现第二套周期体系。
