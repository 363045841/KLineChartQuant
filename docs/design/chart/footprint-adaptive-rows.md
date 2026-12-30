# 足迹图自动行高

足迹支持平均振幅、ATR 与固定跳数三种分行方式，顺序由 `FOOTPRINT_ROW_MODE_OPTIONS` 固定。默认参数集中在 `FOOTPRINT_DEFAULT_PARAMS`（`components/footprint/types.ts`）：平均振幅、样本期 20、目标行数 10、固定跳数 300、不平衡倍数 3、口径为成交额；`DEFAULT_SETTINGS` 与 `FootprintState` 都引用这一份默认值。

- 平均振幅取最近 `rowPeriod` 根已收盘 K 线的 `high - low` 平均值；ATR 对同样样本计算 Wilder 平均真实波幅。两者都排除最后一条仍在更新的 K 线，样本不足时使用实际可用收盘柱；没有可用收盘柱时按 1 tick。
- 自动行高按最小价格 tick 取整：`rowTicks = max(1, round(amplitude / targetRows / tickSize))`；样本期与目标行数必须是正整数，非法参数显式抛错。目标行数越小，价格网格越粗，实际行数相应减少。
- 固定模式直接使用 `ticksPerRow`；`rowMode` 未指定时，显式 `ticksPerRow` 仍按固定模式解释。
- `FootprintState` 在十进制整数域计算档位宽度 `rowSize = rowTicks × tickSize`（`parseDecimal`/`formatDecimal` + `BigInt`，避免浮点除法），作为 `rowSize` 交给数据服务/Connector 分桶。
- 行高一次拟合后固定：只有品种（source/id）、周期、复权、`tickSize` 或分行参数（`rowMode`/`rowPeriod`/`targetRows`/`ticksPerRow`）变化才重新拟合。拟合身份变化会改变 `seriesKey`，`FootprintController` 释放旧序列并按新 `rowSize` 重新请求可见区间；新 K 线只补新增可见区间，不改变档位宽度，也不清空已有桶。
- 设置来自 `DEFAULT_SETTINGS`，`visibleWhen` 让固定/平均振幅/ATR 的专属参数按当前分行方式显隐。渲染层只消费投影后的 `FootprintSeries.rowSize`，据此判断档位是否能放下文字。
- 足迹层使用 `role: 'overlay'` 与 `RENDERER_PRIORITY.OVERLAY`，成交行、档位数字与列脚 Delta 统一交给 Scene 的覆盖层目标绘制；同一覆盖层按 z 排序，避免后画的实体遮住前面的成交标记。
- 不平衡固定按成交量比较相邻档位，与 `metric` 展示口径无关；成交量与成交额由数据源一次返回，`metric` 只改变展示值，Delta 与文本模式切换不重新请求。
