# 分时纵轴按可见行情分配范围

分时自动价格范围由 `computeTimeSharePriceRange(prices, preClose)`（`engine/chartModel/impl/modes/timeShareMath.ts`）与 `TimeShareMode.computePaneRange` 共同定义；可见范围包含价格与均价，并在昨收有效时一起纳入范围。

## 规则

- 遍历当前可见区间 `[max(0, range.start), min(range.end, data.length))` 内每个 `TimeShareData` 的 `price` 与 `average`，只保留有限数值；没有任何有限价格时返回 `null`，主图不更新范围。
- `preClose` 经 `resolveTimeShareBaseline` 只接受正的有限数；有效时把昨收也并入最小/最大值，保证 0% 参考线、百分比轴与涨跌面积共享的基准不会被自动范围裁出；缺失或无效时不补造基准，仅按可见价格与均价拟合。
- 留白：`span = max - min`；`span > 0` 时每侧留白为 `span * 0.1`（10%），否则按 `(Math.abs(min) || 1) * 0.0001` 留白；最终范围为 `[min - padding, max + padding]`。两条曲线合计约占总区间 83%（当昨收不额外扩大值域时）。
- 五日视图中 `preClose` 来自第一交易日（由 `TimeShareBuffer.getPreClose()` 提供），其余交易日昨收不改变主图自动范围。
- 手动锁定纵轴范围、纵向缩放与轴平移优先于自动范围；自动范围变化不覆盖用户锁定范围。

回归位于 `engine/chartModel/impl/modes/__tests__/timeShareMath.test.ts`，覆盖低波动、跳空、价格/均价超出、平盘、无效价格与五日基准。
