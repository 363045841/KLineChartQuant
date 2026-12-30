# Footprint 成交额口径

Footprint 支持按「成交量（base asset）」或「成交额（价 × 量，quote asset）」展示，切换口径只改变显示值，不重新聚合或重新请求。

- Connector 在分桶阶段同时累计成交量与成交额，响应中每个档位同时返回 `bid`/`ask` 与 `bidTurnover`/`askTurnover`；同一根 K 线查询的成交额之和与 K 线 `turnover` 同源。
- 前端投影（`components/footprint/impl/buildFootprint.ts`）按 `metric` 选择每个档位展示的 `bid`/`ask`，并用同一口径累计 `delta = askTotal - bidTotal`；`textMode` 只影响绘制。
- 不平衡固定比较相邻档位的**成交量**（`bid`/`ask`，与展示口径无关），由投影阶段计算 `bidImbalance`/`askImbalance`。
- `rowSize` 由图表在十进制整数域用 `tickSize × rowTicks` 推导，不使用浮点除法决定价格档位；价格与数量的精确聚合由 Connector 以十进制字符串/有理数完成，前端只做最终格式化。
- 默认口径为成交额（`FOOTPRINT_DEFAULT_PARAMS.metric = 'turnover'`）；用户可在 `settings.footprintMetric` 中切换。
