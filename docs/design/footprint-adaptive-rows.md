# 足迹图自动行高

足迹支持平均振幅、ATR 与固定三种分行方式，菜单选项顺序固定。足迹模式默认按最近 20 根
已收盘 K 线的平均振幅除以目标行数 10 得到档位高度；目标行数默认 10，只作为范围约束，
只要结果为正就会产生至少一个档位。固定模式直接使用 `ticksPerRow`；未给出分行方式时，
显式 `ticksPerRow` 仍按固定模式解释。

自动模式排除最后一条正在更新的 K 线，用已收盘柱的 `high - low`（平均振幅）或 Wilder
ATR 计算；样本期与目标行数必须是正整数。数据源没有可用收盘柱时使用 1 tick。

行高按最小价格 tick 取整，最小为 1 tick，保证同一序列使用统一价格网格；目标行数越小，
价格网格越粗，实际行数相应减少。档位宽度为 `rowTicks × tickSize`，由 `FootprintState`
在十进制整数域算出，作为 `rowSize` 交给 Connector 分桶。

行高一次拟合后固定：只有品种、周期、`tickSize` 或分行参数变化才重新拟合。拟合身份变化
会改变数据序列身份，`FootprintController` 释放旧序列并按新 `rowSize` 重新请求可见区间；
新 K 线只补新增的可见区间，不改变档位宽度，也不会清空已有桶。实时活跃柱只影响当前 bar
的刷新。

设置来自 `DEFAULT_SETTINGS`，UI 与控制器共用一个来源；`visibleWhen` 让固定、平均振幅与
ATR 的专属参数按当前分行方式显隐。渲染层只消费投影后的 `FootprintSeries.rowSize`，
据此判断档位是否能放下文字。

足迹层使用 `role: 'overlay'` 与 `RENDERER_PRIORITY.OVERLAY`，成交行、档位数字与 Delta
统一绘制到 `overlayCtx`；同一覆盖层按 z 排序，避免后画的实体遮住前面的成交标记。

不平衡固定按成交量比较相邻档位，与 `metric` 展示口径无关。成交量与成交额由 Connector
一次返回，`metric` 只改变展示值；Delta 与数字切换不重新请求。
