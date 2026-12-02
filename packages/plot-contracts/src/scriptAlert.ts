/**
 * 脚本警报事件：脚本执行的一种输出，与绘图序列并列。
 *
 * 运行时只在实时帧对应的 K 线上产出事件；历史加载、回放与前插都不产生事件，
 * 因此事件本身不需要再带“是否实时”的标记。
 */

/** 警报脚本的默认频率，也可由规则覆盖。 */
export type ScriptAlertFrequency = 'once' | 'per-bar' | 'per-bar-close' | 'all'

/** 一次实时行情更新的时间与收盘状态，历史加载不携带此字段。 */
export interface ScriptRealtimeBar {
  readonly barTime: number
  readonly time: number
  readonly closed: boolean
}

/** 判断脚本声明的频率是否受支持。 */
export function isScriptAlertFrequency(value: unknown): value is ScriptAlertFrequency {
  return (
    value === 'once' || value === 'per-bar' || value === 'per-bar-close' || value === 'all'
  )
}

/**
 * 警报参考线与规则输入的绑定。
 *
 * 只由警报脚本声明，不参与绘图样式；价格 = basePrice + pricePerUnit × 输入值。
 */
export interface AlertLineBinding {
  readonly input: string
  readonly basePrice: number
  readonly pricePerUnit: number
  readonly minExclusive?: number
  readonly maxExclusive?: number
}

/** 一列绘图及其警报绑定；plot 是 `plot.*` 的列名。 */
export interface AlertLineReference extends AlertLineBinding {
  readonly plot: string
}

/** 一次警报的结构化附加上下文；由脚本在触发点显式给出。 */
export interface ScriptAlertContext {
  /** 条件文案，规则模板里的 `{{condition}}`。 */
  readonly condition?: string
  /** 触发价位，规则模板里的 `{{level}}`。 */
  readonly level?: number
}

export interface ScriptAlertEvent {
  readonly message: string
  /** 事件所在 bar 的时间戳，不是墙钟时间。 */
  readonly barTime: number
  /** 产生事件时的实时价格，也是该 bar 的收盘价。 */
  readonly price: number
  /** 触发 bar 的开高低收与成交量；实时帧是当前未完成 bar。 */
  readonly open: number
  readonly high: number
  readonly low: number
  readonly volume: number
  /** 脚本声明的条件文案。 */
  readonly condition?: string
  /** 脚本声明的触发价位。 */
  readonly level?: number
}
