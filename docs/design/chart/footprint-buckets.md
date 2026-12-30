# 足迹按价格档位聚合

足迹数据按「成交 → bar × 价格档位 × 主动方向」聚合在 Connector 完成，前端只消费聚合结果，不持有成交缓冲或再聚合成交。

## 查询契约

`POST /api/v2/market-data/footprint/range`（`data/provider/protocol/types.ts`、`protocol/v2/protocol.schema.json`）：

```jsonc
// 请求
{
  "sourceId": "binance",
  "instrumentId": "...",
  "rowSize": "1.00",
  "ranges": [{ "from": 1796303040000, "to": 1796303100000 }]
}
// 响应
{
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

- `ranges` 由图表按自己的 bar 边界切好，左闭右开；bar 边界只有图表一份事实，Connector 不按周期重算，避免会话、时区、自聚合周期错位。
- `rowSize` 是价格档位宽度，由 `rowTicks × tickSize` 在十进制整数域算出，与 `tickSize` 对齐。
- 每个 cell 同时返回成交量（`bid`/`ask`）与成交额（`bidTurnover`/`askTurnover`）；口径切换不重新请求，不平衡固定按成交量判定。
- `tier` 是档位索引（十进制字符串），`price = tier × rowSize`；前端只做展示与对齐，不再分桶。`rowSize` 以请求参数为准（`parseFootprintSeries(value, rowSize)`），不从响应重复读取。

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
        ↑ footprint/range（行情范围 + 档位宽度）
```

- `FootprintState` 的 `supported` / `enabled` / `rowSize` / `demand` / `renderState` 都是纯 computed。`demand` 状态为 `inactive` / `pending` / `unsupported` / `active`；只有 `active` 时控制器取数。
- 拟合身份（品种、周期、复权、`tickSize`、分行参数）与当前档位不匹配时 `demand` 为 `pending`，不会拿旧档位为新品种取数。
- 能力判定只在 state 的 `supported` 读 `instrument.capabilities.footprint?.history === true`；未加载品种时能力未知不置灰，加载后按真实能力判定。
- state 的 `demand` 不读当前时间：它给出可见 `ranges` 与最后一根 `tail` 的边界，控制器用当前时间判断 `tail` 是否仍在更新；已收盘则并入历史补齐，computed 保持纯函数。
- 控制器单循环优先按可见 `ranges` 升序补齐历史（每批 `HISTORY_BATCH`），覆盖完再刷新当前 bar；当前 bar 用 `refresh` 而不写入历史覆盖。历史失败批次重试一次后进入冷却跳过，不阻塞其他可见 bar；当前 bar 刷新失败保留上次内容。
- 覆盖事实来自请求 `ranges` 的 `covered` 集合，不依赖后端为无成交 bar 返回空结果。只有内容变化才发布快照并重绘；相同档位轮询完全静默。
- 展示口径（`metric`）与文本模式（`textMode`）只影响 `renderState` 投影，不重建数据序列、不改变 `seriesKey`。
