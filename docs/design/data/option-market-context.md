# 期权数据由宿主注入

## 背景

期权行情不来自 K 线数据源，而来自一套独立的采集与只读服务：采集器定时抓取期权链，只读服务把快照、历史聚合位与历史波动率整理成三类序列。这套服务只存在于部署侧，库本身既不知道取数地址，也不该内置缓存与重试。

此前把取数写进 core，会带来三个问题：

- 契约层只能看到裸数组，字段口径散落在取数实现里，换数据源就得改 core。
- 缺失值用 `NaN` 当哨兵，算术上静默传播，跨线程与 JSON 传输时又变成 `null`，同一个"缺失"出现两种表示。
- 取数预算、超时与取消没有统一入口，跨线程载荷无从约束。

现在把取数抽成一个端口：库只声明"要什么"，由宿主提供"从哪拿"。

## 契约

请求、行与默认窗口都在 `packages/plot-contracts/src/market.ts`。三组序列互相独立，不能拼成一条曲线：

| 序列 | 用途 | 口径 |
| --- | --- | --- |
| `OptionLevelsRow` | 主图关键位（翻转位、墙、痛点、σ 带） | 近月为主，`allChain*` 为 90 天全链聚合 |
| `OptionHistoricalRow` | 历史聚合位（5 个价位） | 非等间隔快照（中位 16 分钟一条），不是本地反算 |
| `OptionVolHistoryRow` | 历史回填波动率 | 固定 30 天到期的平值 IV，与近月的期限不同 |

`IndicatorMarketContext` 因此新增四项：

```ts
readonly optionUnderlying: string | null
loadOptionLevels(request: OptionLevelsRequest, signal?: AbortSignal): Promise<readonly OptionLevelsRow[]>
loadOptionVolHistory(request: OptionVolHistoryRequest, signal?: AbortSignal): Promise<readonly OptionVolHistoryRow[]>
loadOptionHistorical(request: OptionHistoricalRequest, signal?: AbortSignal): Promise<readonly OptionHistoricalRow[]>
```

`optionUnderlying` 是当前图表品种映射到的期权标的（`BTCUSDT` → `BTC`），映射表由宿主配置层维护；没有映射时为 `null`，脚本据此判定本图没有期权数据。

## 端口

`packages/core/src/engine/calculation/market/types.ts` 声明 `OptionFeed`：三个方法与上面的 `loadOption*` 一一对应。宿主实现它，并在创建运行时注入：

```ts
createMarketRuntime({ optionFeed })
```

未注入时归一化为 `NO_OPTION_FEED`：三个方法恒返回空数组。归一化只在 `createMarketRuntime` 一处发生，下游永远拿到一个可用端口，不需要再判空。

## 缺失语义

- 单个字段缺失是 `null`，不是 `NaN`。`null` 能穿过 JSON、能在编译期逼消费方处理，`NaN` 只在本地算术里"看起来像数字"。
- 整条序列缺失是空数组，不是抛错。期权数据是可选输入，取不到等同于"本图没有期权数据"，与查询失败同语义。
- 不提供 `?? 最近值` 之类的兜底：缺失就是缺失，时间序列上的断点必须如实呈现。

## 不变量

- core 不 import 任何 HTTP、采集或缓存实现；取数地址、超时与缓存有效期都属于端口实现。
- 三条序列各自独立取数，任何一条缺失都不影响另外两条。
- 未注入端口时，图表与脚本的行为与没有期权能力时完全一致。
