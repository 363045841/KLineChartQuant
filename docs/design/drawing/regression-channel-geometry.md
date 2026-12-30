# 回归通道几何

本文规定回归通道的数据拟合、端点方向与通道宽度语义；不覆盖交互拖拽边界与渲染原语执行。

## 拟合模型

`geometry/impl/regressionChannel.ts` 的 `computeRegressionChannel(values, firstIndex, secondIndex, sigma)` 统一以数据索引为坐标轴：

- 先按索引排序得到 `startIndex = min(i0, i1)` 与 `endIndex = max(i0, i1)`；要求 `values.length >= 2`、两个索引均为整数且落在 `[0, values.length - 1]`，否则返回 `null`。
- `computeLinearRegression(values.slice(startIndex, endIndex + 1))` 使用中心化最小二乘（`x = i - xMean`、`y = values[i] - yMean`）计算 `slope`、`intercept`，残差标准差采用总体标准差 `sqrt(sum(residual²) / n)`。
- `value(index) = intercept + slope * (index - startIndex)`；`firstValue = value(firstIndex)`、`secondValue = value(secondIndex)`，端点顺序只决定几何端点归属，不改变拟合趋势方向。
- `sigma` 非有限或小于 0 时使用默认值 `2`；`offset = stdDev * sigma`。

## 几何消费

- `RegressionChannelType` 的两个持久锚点只框定数据时间范围（槽位 `free: 'x'`，价格不参与拟合）；`geometry()` 按左右顺序调用 `computeRegressionChannel`，绘制中轨（虚线）、上轨、下轨与填充区域。
- `computedAnchors` 暴露拟合线左右端点，`handles` 将锚点手柄放在中线左右端点；自动价格范围 `priceRange` 取 `min(firstValue, secondValue) - offset` 到 `max(firstValue, secondValue) + offset`。
- 少于两个样本、非有限价格、越界索引、拟合退化或通道两端重合时不产生几何；`sigma` 参数由 `defineParams` 校验为正有限数。

## 拖拽边界

回归端点与整体移动受已有数据右边界约束，见 [回归通道拖拽的数据右边界](./regression-channel-drag-boundary.md)。
