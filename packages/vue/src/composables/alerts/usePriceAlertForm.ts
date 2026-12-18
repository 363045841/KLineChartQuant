/** 价格警报表单从脚本声明读取条件、时段与参数约束，提交到唯一的警报服务。 */
import {
  createAlertTemplateValues,
  formatLegendPrice,
  renderAlertTemplate,
} from '@363045841yyt/klinechart-core'
import { isKLineAdjustment, supportedBarPeriods } from '@363045841yyt/klinechart-core/market-data'
import { compareKLinePeriod, formatKLinePeriod } from '@363045841yyt/klinechart-plot-contracts'
import { alertPlaceholders } from './placeholders.js'
import type {
  AlertChannel,
  AlertDraft,
  AlertFrequency,
  AlertRule,
  AlertScriptDefinition,
  AlertService,
} from '@363045841yyt/klinechart-core/controllers'
import { computed, reactive, ref } from 'vue'

const CONDITION_INPUTS = [
  { kind: 'price', key: 'priceCondition' },
  { kind: 'channel', key: 'channelCondition' },
  { kind: 'change', key: 'changeCondition' },
] as const

const FREQUENCIES = [
  { id: 'once', label: '仅一次' },
  { id: 'per-bar', label: '每根 K 线一次' },
  { id: 'per-bar-close', label: '每根 K 线收盘' },
  { id: 'all', label: '每次满足条件' },
] as const satisfies readonly { id: AlertFrequency; label: string }[]

const WEEKDAYS = [
  { id: '2', label: '一' }, { id: '3', label: '二' }, { id: '4', label: '三' },
  { id: '5', label: '四' }, { id: '6', label: '五' }, { id: '7', label: '六' },
  { id: '1', label: '日' },
]

const CHANNELS = [
  { id: 'in-app', label: '应用内通知' },
  { id: 'sound', label: '声音' },
]

const DAY_MS = 24 * 60 * 60_000

/** 结束时间的快捷选项；都从当前时间起算。 */
const EXPIRATION_PRESETS = [
  { label: '1 天', days: 1 },
  { label: '3 天', days: 3 },
  { label: '1 周', days: 7 },
] as const

/** 模板预览使用的一根 K 线；来自图表已加载数据。 */
export interface AlertPreviewBar {
  readonly timestamp: number
  readonly open: number
  readonly high: number
  readonly low: number
  readonly close: number
  readonly volume?: number
}

/** 新建规则的默认消息；通道条件没有单一价位，不写 level。 */
function defaultMessage(kind: 'price' | 'channel' | 'change'): string {
  return kind === 'channel'
    ? '{{ticker}} {{condition}}（{{interval}}），最新价 {{close}}'
    : '{{ticker}} {{condition}} {{level}}（{{interval}}），最新价 {{close}}'
}

/** 新建用右键价格，编辑用实例快照。 */
export type PriceAlertTarget =
  | { readonly mode: 'create'; readonly spec: Pick<AlertDraft, 'instrument' | 'period' | 'adjust'>; readonly priceText: string }
  | { readonly mode: 'edit'; readonly rule: AlertRule }

/** 把到期时间按本地时区填入 datetime-local，保留时间精度。 */
function localDateTime(timestamp: number): string {
  const date = new Date(timestamp)
  return new Date(timestamp - date.getTimezoneOffset() * 60_000).toISOString().slice(0, -1)
}

/** 新建表单的默认结束时间：当前本地时间 + 1 天，精确到分钟。 */
function defaultExpiration(): string {
  return localDateTime(Date.now() + DAY_MS).slice(0, 16)
}

/** 将脚本时段还原为表单的两个时间字段和星期选项。 */
function sessionFields(value: string) {
  const [range, days] = value.split(':')
  const [from = '', to = ''] = (range ?? '').split('-')
  return {
    start: from ? `${from.slice(0, 2)}:${from.slice(2)}` : '',
    end: to ? `${to.slice(0, 2)}:${to.slice(2)}` : '',
    weekdays: WEEKDAYS.filter(({ id }) => days === undefined || days.includes(id)).map(({ id }) => id),
  }
}

/** 构建单次打开的草稿，切换条件时保留已经填写的值。 */
export function usePriceAlertForm(
  alerts: AlertService,
  script: AlertScriptDefinition,
  target: PriceAlertTarget,
  previewOptions: { readonly sample?: AlertPreviewBar },
) {
  const rule = target.mode === 'edit' ? target.rule : undefined
  const spec = target.mode === 'edit' ? target.rule : target.spec
  const inputs = new Map(script.inputs.map((input) => [input.path, input]))
  /** 内置表单与脚本声明同时发布，缺字段时报告具体的契约错误。 */
  function input(key: string) {
    const definition = inputs.get(key)
    if (!definition) throw new Error(`价格警报脚本缺少参数 ${key}`)
    return definition
  }

  /** 草稿优先读取实例值，缺省字段使用脚本定义。 */
  function value(key: string) {
    return rule?.inputs[key] ?? input(key).default
  }

  /** 选项标签由脚本提供，交易时段需要行情提供市场配置。 */
  function options(key: string) {
    const declaration = input(key)
    if (declaration.options === undefined) throw new Error(`价格警报参数 ${key} 缺少选项`)
    return declaration.options.map((option) => ({ id: option.value, label: option.label }))
  }

  const conditions = CONDITION_INPUTS.flatMap(({ kind, key }) =>
    options(key).map((option) => ({ ...option, kind, key })),
  )
  const condition = conditions.find((item) => item.kind === value('kind') && item.id === value(item.key))
  if (!condition) throw new Error('价格警报条件无效')
  const defaultSession = String(input('activeSession').default)
  const sessions = options('activeSession').map((option) => ({
    ...option,
    disabled: option.id !== defaultSession && spec.instrument.marketModelId === undefined,
  }))
  const periods = supportedBarPeriods(
    { instrument: spec.instrument.capabilities },
    isKLineAdjustment(spec.adjust) ? spec.adjust : undefined,
  )
  if (!periods.some((period) => period === spec.period)) throw new Error(`品种不支持周期 ${spec.period}`)
  const periodOptions = [...periods]
    .sort(compareKLinePeriod)
    .map((period) => ({ id: period, label: formatKLinePeriod(period) }))

  /** 通道以右键价格为中轴展开；宽度取脚本自己的默认涨跌幅，不另写一份常量。 */
  function channelRange(priceText: string): { lower: string; upper: string } {
    const anchor = Number(priceText)
    const width = Number(input('percent').default)
    if (!Number.isFinite(anchor) || !Number.isFinite(width) || width <= 0)
      throw new Error('无效的警报价格或通道宽度')
    return {
      lower: formatLegendPrice(anchor * (1 - width / 100)),
      upper: formatLegendPrice(anchor * (1 + width / 100)),
    }
  }
  const range = target.mode === 'create'
    ? channelRange(target.priceText)
    : { lower: String(value('lower')), upper: String(value('upper')) }
  const initialExpiration = rule?.expiresAt
  const expirationText = initialExpiration === undefined ? defaultExpiration() : localDateTime(initialExpiration)
  const channels: AlertChannel[] = rule ? [...rule.channels] : ['in-app']
  const draft = reactive({
    condition,
    period: spec.period,
    frequency: rule?.frequency ?? FREQUENCIES[0].id,
    price: target.mode === 'create' ? target.priceText : String(value('price')),
    lower: range.lower,
    upper: range.upper,
    percent: String(value('percent')),
    bars: String(value('bars')),
    activeSession: String(value('activeSession')),
    ...sessionFields(String(rule?.inputs.customSession ?? '')),
    expires: initialExpiration === undefined ? 'never' : 'date',
    expiresAt: expirationText,
    channels,
    message: rule?.message ?? defaultMessage(condition.kind),
  })
  const nameOverride = ref<string | null>(rule?.name ?? null)
  const name = computed({
    get: () => nameOverride.value ?? automaticName.value,
    set: (value: string) => { nameOverride.value = value },
  })
  const automaticName = computed(() => {
    const condition = draft.condition
    const target = condition.kind === 'price' ? draft.price
      : condition.kind === 'channel' ? `${draft.lower}–${draft.upper}`
      : `${draft.percent}% · ${draft.bars} 根 K 线`
    return `${spec.instrument.symbol} ${condition.label} ${target}`
  })

  /** 可选占位符：通道条件没有单一价位。 */
  const placeholders = computed(() =>
    alertPlaceholders(draft.condition.kind === 'channel' ? ['level'] : []),
  )

  /** 用图表末根 K 线渲染预览；没有行情时返回空串，不伪造读数。 */
  const preview = computed(() => {
    const sample = previewOptions.sample
    if (!sample) return ''
    const kind = draft.condition.kind
    // 涨跌条件的真实基线是 close[bars]，预览用末根收盘价近似。
    const level = kind === 'price'
      ? Number(draft.price)
      : kind === 'change'
        ? sample.close * (1 + (Number(draft.percent) / 100) * (draft.condition.id === '上涨' ? 1 : -1))
        : undefined
    return renderAlertTemplate(
      draft.message,
      createAlertTemplateValues({
        ticker: spec.instrument.symbol,
        exchange: spec.instrument.exchange,
        interval: draft.period,
        name: name.value,
        message: `${draft.condition.label} ${formatLegendPrice(sample.close)}`,
        bar: {
          open: sample.open,
          high: sample.high,
          low: sample.low,
          close: sample.close,
          volume: sample.volume ?? 0,
        },
        barTime: sample.timestamp,
        firedAt: Date.now(),
        condition: draft.condition.label,
        ...(level !== undefined && Number.isFinite(level) ? { level } : {}),
      }),
    )
  })

  /** 通过脚本参数的范围统一校验数值字段。 */
  function readNumber(key: 'price' | 'lower' | 'upper' | 'percent' | 'bars'): number {
    const field = input(key)
    const raw = draft[key]
    const value = Number(raw)
    if (raw.trim() === '' || !Number.isFinite(value) ||
      (field.min !== undefined && value < field.min) ||
      (field.max !== undefined && value > field.max) ||
      (key === 'bars' && !Number.isInteger(value))) {
      throw new Error(`${field.label}超出允许范围`)
    }
    return value
  }

  /** 仅提交当前条件真正消费的参数，由脚本补齐其余默认值。 */
  function conditionInputs(): AlertDraft['inputs'] {
    const { kind, key, id } = draft.condition
    const selectors = { kind, [key]: id }
    if (kind === 'price') return { ...selectors, price: readNumber('price') }
    if (kind === 'change') return { ...selectors, percent: readNumber('percent'), bars: readNumber('bars') }
    const lower = readNumber('lower')
    const upper = readNumber('upper')
    if (lower >= upper) throw new Error('通道下沿必须低于上沿')
    return { ...selectors, lower, upper }
  }

  /** 自定义时段使用与脚本时间 API 相同的 HHmm-HHmm:星期 格式。 */
  function sessionInputs(): AlertDraft['inputs'] {
    const activeSession = draft.activeSession
    if (activeSession !== '自定义时段') return { activeSession }
    if (!draft.start || !draft.end || !draft.weekdays.length) throw new Error('请选择完整的自定义时段')
    return {
      activeSession,
      customSession: `${draft.start.replace(':', '')}-${draft.end.replace(':', '')}:${draft.weekdays.join('')}`,
    }
  }

  /** 新建时禁止选择过去；编辑保留原值，不因过期而让整张表单无效。 */
  const expirationMin = target.mode === 'create' ? localDateTime(Date.now()).slice(0, 16) : undefined

  /** 快捷结束时间从当前时间重新起算，并切到指定时间。 */
  function setExpiration(days: number): void {
    draft.expires = 'date'
    draft.expiresAt = localDateTime(Date.now() + days * DAY_MS).slice(0, 16)
  }

  /** 共用校验与参数编码，按表单模式提交。 */
  function submit(): void {
    if (draft.channels.length === 0) throw new Error('至少选择一个推送渠道')
    const message = draft.message.trim()
    if (!message) throw new Error('消息不能为空')
    const keepsExpiration = initialExpiration !== undefined && draft.expiresAt === expirationText
    const expiresAt = draft.expires === 'date'
      ? keepsExpiration ? initialExpiration : Date.parse(draft.expiresAt)
      : undefined
    if (expiresAt !== undefined && !keepsExpiration && !(expiresAt > Date.now())) {
      throw new Error('结束时间必须晚于当前时间')
    }
    const fields = {
      name: name.value.trim() || automaticName.value,
      period: draft.period,
      inputs: { ...conditionInputs(), ...sessionInputs() },
      frequency: draft.frequency,
      channels: draft.channels,
      message,
    }
    if (target.mode === 'edit') {
      alerts.update(target.rule.id, { ...fields, expiresAt: expiresAt ?? null })
    } else {
      alerts.create({
        ...fields,
        editorKind: 'price-alert',
        definitionId: script.id,
        instrument: spec.instrument,
        adjust: spec.adjust,
        expiresAt,
      })
    }
  }

  /** 多选集合的共享切换语义：再次点击已选项即取消。 */
  function toggle(target: 'channels' | 'weekdays', id: string): void {
    if (target === 'weekdays') {
      const days = draft.weekdays
      draft.weekdays = days.includes(id) ? days.filter((day) => day !== id) : [...days, id]
    } else if (id === 'in-app' || id === 'sound') {
      const channels = draft.channels
      draft.channels = channels.includes(id) ? channels.filter((channel) => channel !== id) : [...channels, id]
    }
  }

  /** 菜单只分发稳定选项 ID，草稿保留脚本对应的定义。 */
  function selectCondition(id: string): void {
    const option = conditions.find((item) => item.id === id)
    if (option) draft.condition = option
  }

  /** 只接收已声明的频率选项。 */
  function selectFrequency(id: string): void {
    const option = FREQUENCIES.find((item) => item.id === id)
    if (option) draft.frequency = option.id
  }

  return {
    draft, name, conditions, sessions, periodOptions,
    frequencies: FREQUENCIES, weekdays: WEEKDAYS, channels: CHANNELS,
    placeholders, preview,
    expirationMin, expirationPresets: EXPIRATION_PRESETS, setExpiration,
    input, selectCondition, selectFrequency, toggle, submit,
  }
}
