# 足迹按价格档位聚合

## 背景

足迹早期由前端拉取 `trades/range` 的逐笔/聚合成交，再在专用 Worker 里二次聚合。
可见区间稍大就会搬运数万条成交，Worker 协议、增量差量、结果身份对齐和成交缓冲
共同构成了第二套状态；源级能力又从探测结果取，导致能力门禁与数据链路各自漂移。

本设计把「成交 → bar × 价格档位 × 主动方向」的聚合放到 Connector，前端只接收聚合
结果，并删除成交缓冲、Worker 与差量协议。

## 查询契约

`POST /api/v2/market-data/footprint/range`

```jsonc
{
  "sourceId": "binance",
  "instrument": { "id": "...", "symbol": "BTCUSDT", "exchange": "BINANCE", "providerRef": {} },
  "rowSize": "1.00",
  "ranges": [{ "from": 1796303040000, "to": 1796303100000 }]
}
```

- `ranges` 由图表按自己的 bar 边界切好，左闭右开；**bar 边界只有图表一份事实**，
  Connector 不再按周期重算边界，避免会话、时区、自聚合周期造成的错位。
- `rowSize` 是价格档位宽度，由 `rowTicks × tickSize` 在十进制整数域算出；
  与 `tickSize` 对齐，不使用浮点除法。
- 单次最多 512 根 bar、跨度 7 天、扫描 50 万笔成交；超限返回 422，不静默截断。

响应：

```jsonc
{
  "rowSize": "1.00",
  "bars": [{
    "timestamp": 1796303040000,
    "cells": [{
      "tier": "51786", "price": "51786",
      "bid": "1.2", "ask": "0.8",
      "bidTurnover": "621432", "askTurnover": "414288"
    }]
  }]
}
```

- 成交量与成交额**同时返回**：展示口径切换不重新请求；不平衡固定按成交量判定。
- `tier` 是档位索引（wire 字符串），`price = tier × rowSize`；前端只做格式化，不再做分桶。
- 后端可以继续返回 `volumeUnit`、`applied` 或 bar 边界；前端契约只保留实际消费的
  `rowSize` 与 `bars[].timestamp/cells`，避免出现无人读取却需要维护的字段。

## 前端链路

```
settings / dataView / activeBuffer / visibleRange
        ↓ 纯 computed：能力、options、fitKey、可见 ranges、tail
FootprintState（唯一推导源：demand + renderState）
        ├─ 档位只在 fitKey 变化时拟合一次，之后固定
        └─ demand 模式切换即从 inactive 变为 active
        ↓ 订阅 demand
FootprintController（副作用：建/换序列 + 单循环取数）
        ├─ 历史按升序小批补齐，覆盖完再刷当前 bar
        └─ 同一时刻最多一个在途请求；快照写回 state
FootprintBucketStore（唯一缓存）
        ↑ POST footprint/range（行情范围 + 档位宽度）
```

- `FootprintState` 的 `supported` / `enabled` / `fitKey` / `demand` / `renderState` 都是纯 computed；
  模式切换会把 demand 从 inactive 直接推到 active，控制器同步建序列并发起第一个 range。
- 档位宽度是拟合一次后固定的显式状态：只有品种、周期、`tickSize`、分行参数变化才重新拟合；
  新 K 线只增加可见区间，不改变 `seriesKey`，旧桶不会被清空。
- 拟合身份与当前档位不匹配时 demand 为 `pending`，绝不会拿旧档位为新品种取数。
- 能力判定只在 state 的 `supported` 读 `instrument.capabilities.footprint.history`。
- state 的 `demand` 不读当前时间：它给出可见 `ranges` 与最后一根 `tail` 的边界，控制器用
  当前时间判断 `tail` 是否仍实时；已收盘就并入历史补齐，computed 保持纯函数。
- 当前 bar 用 refresh 而不写历史覆盖；单循环优先补齐可见历史，覆盖完再刷新当前 bar。
- 历史未覆盖时当前 bar 让位；失败批次重试一次后冷却跳过，不阻塞其他可见 bar。
- 覆盖事实来自请求 `ranges`，不依赖后端为无成交 bar 返回空结果。
- 只有内容变化才提交并重绘；轮询返回相同档位时完全静默。
- 展示口径与文本模式只影响 renderState 投影，不重建数据序列。

## 删除的旧链路

- `data/trades`（成交缓冲、区间合并、SSE 成交源）整体删除。
- 足迹 Worker、执行器、差量协议与结果身份对齐删除。
- `dataState.readyMarket`、`dataState.trades` 与「按引用清空成交」一并删除；
  品种描述随活动 Buffer 快照发布。

## 验证

- Connector：档位取整、买卖方向、成交量/成交额双口径、区间校验、扫描边界。
- 前端：缓存覆盖/去重/失败重试；投影口径与对角不平衡；控制器能力门禁、平移需求、
  右边界、当前 bar 轮询、档位切换重建；固定行高后新 K 线只补区间、不清空旧桶。
- 真实 Connector 验收：同一根 K 线的足迹成交额与 K 线 `turnover` 对齐。
