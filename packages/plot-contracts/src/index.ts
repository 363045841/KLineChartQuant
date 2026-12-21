/**
 * Plot 契约公共入口：数据模型、声明式契约、组装器与错误码。
 *
 * 生产方（脚本或过渡期的 core 指标）声明并组装 Plot，渲染方只消费组装结果。
 */
export * from './bar.js'
export * from './boxApi.js'
export * from './collector.js'
export * from './color.js'
export * from './compute.js'
export * from './declaration.js'
export * from './definition.js'
export * from './drawing.js'
export * from './drawingApi.js'
export * from './drawingObject.js'
export * from './folderPath.js'
export * from './format.js'
export * from './hline.js'
export * from './klinePeriod.js'
export * from './labelApi.js'
export * from './lineApi.js'
export * from './market.js'
export * from './option.js'
export * from './plots.js'
export * from './scriptAlert.js'
export * from './scriptLog.js'
export * from './shape.js'
export { tradingDayIndex } from './sessionTime.js'
export * from './timeApi.js'
