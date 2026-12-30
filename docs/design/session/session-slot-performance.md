# 时间戳会话槽位解析

`resolveTimestampSessionSlot(timestamp, config)` 在分时与五日分时帧几何中把行情时间戳映射到市场会话的槽位索引。

- 按 IANA 时区缓存只包含 `hour`、`minute` 的 `Intl.DateTimeFormat`，同一市场跨数据点和帧复用；缓存上限 16 个时区，达到上限时整体清空，避免动态时区导致无界增长。
- 槽位映射只解析墙钟分钟，不获取无关年月日字段；使用 ECMAScript `Date` 的 TimeClip 有效范围校验时间戳（`Number.isFinite` 且 `abs <= 8_640_000_000_000_000`），并直接把数字时间戳传给 `Intl`，避免额外 `Date` 对象分配。
- 保留 `Intl` 时区转换，不使用固定 UTC offset，确保美国等市场的 DST 语义不变。
- 槽位规则：`slotMinutes` 缺省或非正时为 1；每段 `sessions` 的槽数为 `floor((close - open) / step)`，非末段区间为 `[open, close)`，末段闭侧端点 `minuteOfDay === close` 落到末槽；不命中任何时段返回 `null`。槽位总数由 `resolveMarketSessionSlots` 按常规 `sessions` 分钟数求和后除以 `slotMinutes` 得到，不因已到达数据量放大。
