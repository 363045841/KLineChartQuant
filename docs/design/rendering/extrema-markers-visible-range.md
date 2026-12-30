# 极值标记可见范围

可视区最高/最低价标注只在真正进入内容区的 bar 范围取极值，范围唯一来源是 `findVisibleBarRange(range, kLineCenters, scrollLeft, paneWidth)`（`engine/viewport/visibleBarIndex.ts`）。

## 规则

- 输入 `range` 是当前可见槽位区间（已夹取到 `start >= 0`）；函数在 `[max(0, range.start), min(range.end - 1, range.start + kLineCenters.length - 1)]` 上寻找首个 `center - scrollLeft >= 0` 的 bar 与最后一个 `center - scrollLeft <= paneWidth` 的 bar，返回闭区间 `{ first, last }`。
- 无 bar 满足条件时返回空区间 `{ first: Math.max(0, range.start), last: first - 1 }`，消费方以 `last < first` 判定空。
- 极值循环只在 `[first, last]` 上运行；标记点屏幕 x 与中心点使用同一投影，线段长度固定，不因靠近 pane 边缘而改变。
- 比较折线基准 bar 的解析（`projectComparison`）与 `visiblePriceExtrema` 复用同一函数，保证“首根可见 bar/百分比基准索引”的定义一致；空区间下比较基准索引回退到 `max(0, range.start)`，该回退不参与极值标记。
