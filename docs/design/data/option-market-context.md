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
- 整条序列缺失是空数组，不是抛错。期权是可选输入，取不到等同于"本图没有期权数据"，**取数失败与没有采集在端口上是同一件事**。
- 失败的可观测性留在数据端（日志与健康检查），不进契约。若让端口抛错，一条可选的行情断线就会让整块指标算不出来，代价远大于收益。
- 不提供 `?? 最近值` 之类的兜底：缺失就是缺失，时间序列上的断点必须如实呈现。

## 取数约定

| 项 | 约定 |
| --- | --- |
| 排序 | 三条序列都按 `capturedAt` 升序，行与行不重复 |
| 精度 | `capturedAt` 是毫秒时间戳（UTC，数据端时钟） |
| 单位 | 金额一律 USD；波动率一律百分数（`68.76` 表示 68.76%），与图表报价同量纲 |
| 可空 | 单个字段缺失是 `null`；整行不可解析的行直接丢弃，不补零 |
| 覆盖 | 关键位五个标的都有；历史聚合与历史波动率只来自 Deribit 历史成交，目前只有 BTC / ETH |

「历史聚合与历史波动率只有 BTC / ETH」是事实而非缺陷：另外三个标的在 Binance，交易所不提供等长的历史成交回填。因此这三条序列对 SOL / BNB / XRP 恒为空数组。

## 默认值

| 请求 | 缺省 | 谁在用 |
| --- | --- | --- |
| `OptionLevelsRequest.historyLimit` | `1`（只要最新一条） | 面板取最新一行 |
| `DEFAULT_OPTION_HISTORY_ROWS` | `1440`（约一天分钟快照） | 脚本一次运行 |
| `DEFAULT_OPTION_HISTORICAL_DAYS` | `120` | 脚本历史段 |
| `DEFAULT_OPTION_VOL_HISTORY_DAYS` | `400` | 脚本长周期对照 |

缺省值写在契约常量里，不在取数实现里各写一份：数据端与脚本对「一天」「一年」的口径必须同源。

## 真实样本

一条 BTC 关键位快照（2026-12-11 采集，字段按本契约映射；数值保留原始精度）：

```json
{
  "capturedAt": 1796977975118,
  "nearTermExpiryIso": "2026-12-25",
  "nearTermDteDays": 13.977139837962962,
  "atmIvPercent": 68.76,
  "spotIndex": 46610.75,
  "gammaFlipUsd": null,
  "gammaFlipSource": "all-chain",
  "callWallUsd": 80000,
  "putWallUsd": 45000,
  "callGammaWallUsd": 50000,
  "putGammaWallUsd": 45000,
  "maxPainUsd": 64000,
  "sigmaLowerUsd": 40339.0585806567,
  "sigmaUpperUsd": 52882.4414193433,
  "sigma2LowerUsd": 34067.36716131341,
  "sigma2UpperUsd": 59154.13283868659,
  "allChainGammaFlipUsd": 53420.06,
  "allChainCallWallUsd": 60000,
  "allChainPutWallUsd": 40000,
  "allChainMaxPainUsd": 60000,
  "putCallOiRatio": 0.7677747949394768,
  "allChainPutCallOiRatio": 0.8080695159588218
}
```

注意 `gammaFlipUsd` 是 `null`：近月全链在 ±20% 扫描范围内没有净 GEX 零点，此时 `gammaFlipSource` 为 `all-chain`，主图用全链翻转位兜底。这类「某段没有值但有兜底来源」是常态，消费方要按字段判断，不要按整行判断。

## 生命周期

- 取消：`AbortSignal` 由调用方持有并随请求透传，数据端必须把它接到自己的 fetch 上；信号触发即停止等待，返回空数组。
- 超时：属于数据端实现（当前是单次请求 8 秒），不进契约，避免不同部署写死同一个数字。
- 释放：数据端归宿主持有，运行时不创建也不销毁它；`MarketRuntime.dispose()` 只停止使用端口，不替宿主关闭连接或清理缓存。

## 不变量

- core 不 import 任何 HTTP、采集或缓存实现；取数地址、超时与缓存有效期都属于端口实现。
- 三条序列各自独立取数，任何一条缺失都不影响另外两条。
- 未注入端口时，图表与脚本的行为与没有期权能力时完全一致。
