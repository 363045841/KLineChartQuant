/** 脚本与行情宿主共享的时间上下文；只包含数据，不携带宿主对象或可写状态。 */
export interface ScriptSessionRange {
  readonly open: number
  readonly close: number
}

/** 交易日换日时刻：指定时区的墙钟时刻。 */
export interface SessionDayBoundary {
  readonly time: string
  readonly zone: string
}

export interface ScriptMarketSession {
  readonly slotMinutes?: number
  readonly timeZone: string
  readonly sessions: readonly ScriptSessionRange[]
  /** 交易日换日时刻；省略表示自然日 00:00。 */
  readonly dayBoundary?: SessionDayBoundary
  /** 市场默认 K 线聚合口径；图表、指标与警报共用。 */
  readonly defaultAggregation?: string
  readonly tradingDays?: readonly number[]
  readonly premarket?: readonly ScriptSessionRange[]
  readonly postmarket?: readonly ScriptSessionRange[]
  /** 夜盘时段，可跨零点；归属下一交易日由 dayBoundary 决定。 */
  readonly overnight?: readonly ScriptSessionRange[]
  readonly approximate?: boolean
  readonly calendars?: readonly {
    readonly year: number
    readonly closedDates: readonly string[]
    readonly specialSessions: readonly { readonly date: string; readonly sessions: readonly ScriptSessionRange[] }[]
    readonly sources?: readonly string[]
    readonly notes?: readonly string[]
  }[]
  readonly extendedSessions?: Readonly<Record<string, {
    readonly premarket: readonly ScriptSessionRange[]
    readonly postmarket: readonly ScriptSessionRange[]
    readonly overnight?: readonly ScriptSessionRange[]
    readonly sources: readonly string[]
  }>>
  readonly sources?: readonly string[]
  readonly notes?: readonly string[]
}

export interface ScriptTimeContext {
  readonly period: string
  readonly session: ScriptMarketSession
}
