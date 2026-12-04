# Footprint 成交额口径

## 目标

Footprint 支持按「成交量（base asset）」或「成交额（价 × 量，quote asset）」展示，
切换口径只改变显示值，不重新聚合成交。

## 实现

- Connector 在分桶阶段同时累计成交量与成交额：成交额按十进制有理数计算，避免浮点误差。
- 响应中的每个档位同时返回 `bid/ask`（成交量）与 `bidTurnover/askTurnover`（成交额）。
- 前端投影按 `footprintMetric` 选择展示值；`delta` 由投影按同一口径计算。
- 不平衡固定比较相邻档位的**成交量**，与展示口径无关。
- 文本模式（Volume / Delta / Bid Ask）只影响绘制，不影响请求或缓存身份。

## 精度

价格与成交量在 Connector 内以十进制字符串解析为有理数再求和；响应输出定点字符串。
前端只在最终格式化时转换为 `Number`，不用浮点除法决定价格档位。

## 与 K 线成交额的关系

足迹查询与 K 线来自同一数据源。对同一根已收盘 K 线，档位成交额之和应与该 K 线
`turnover` 一致；真实 Connector 验收用例覆盖这一断言。

## 默认

默认口径为成交额；用户可在 `settings.footprintMetric` 中切换。
