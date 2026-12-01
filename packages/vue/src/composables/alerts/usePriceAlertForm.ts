/** 价格警报表单从脚本声明读取条件、时段与参数约束，提交到唯一的警报服务。 */
import { formatLegendPrice } from '@363045841yyt/klinechart-core'
import type {
  AlertChannel,
  AlertDraft,
  AlertFrequency,
  AlertScriptDefinition,
  AlertService,
} from '@363045841yyt/klinechart-core/controllers'
import { computed, reactive, ref, shallowRef } from 'vue'

export const PRICE_ALERT_ID = 'PriceAlert'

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

/** 构建单次打开的草稿，切换条件时保留已经填写的值。 */
export function usePriceAlertForm(
  alerts: AlertService,
  script: AlertScriptDefinition,
  spec: Pick<AlertDraft, 'instrument' | 'period' | 'adjust'>,
  initialPriceText: string,
) {
  const inputs = new Map(script.inputs.map((input) => [input.key, input]))
  /** 内置表单与脚本声明同时发布，缺字段时报告具体的契约错误。 */
  function input(key: string) {
    const definition = inputs.get(key)
    if (!definition) throw new Error(`价格警报脚本缺少参数 ${key}`)
    return definition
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
  const defaultCondition = conditions.find((item) => item.id === input('priceCondition').default)
  if (!defaultCondition) throw new Error('价格警报脚本缺少默认条件')
  const defaultSession = String(input('activeSession').default)
  const sessions = options('activeSession').map((option) => ({
    ...option,
    disabled: option.id !== defaultSession && spec.instrument.sessionId === undefined,
  }))
  const periods = spec.instrument.capabilities.bars?.periods
  if (!periods?.some((period) => period === spec.period)) throw new Error(`品种不支持周期 ${spec.period}`)
  const periodOptions = periods.map((period) => ({ id: period, label: period }))

  /** 通道以右键价格为中轴展开；宽度取脚本自己的默认涨跌幅，不另写一份常量。 */
  function channelRange(): { lower: string; upper: string } {
    const anchor = Number(initialPriceText)
    const width = Number(input('percent').default)
    if (!Number.isFinite(anchor) || !Number.isFinite(width) || width <= 0)
      throw new Error('无效的警报价格或通道宽度')
    return {
      lower: formatLegendPrice(anchor * (1 - width / 100)),
      upper: formatLegendPrice(anchor * (1 + width / 100)),
    }
  }
  const range = channelRange()

  const frequency = shallowRef<(typeof FREQUENCIES)[number]>(FREQUENCIES[0])
  const draft = reactive({
    condition: defaultCondition,
    period: spec.period,
    price: initialPriceText,
    lower: range.lower,
    upper: range.upper,
    percent: String(input('percent').default),
    bars: String(input('bars').default),
    activeSession: defaultSession,
    start: '',
    end: '',
    weekdays: WEEKDAYS.map((day) => day.id),
    expires: 'never',
    expiresAt: '',
    channels: ['in-app'] as string[],
  })
  const nameOverride = ref<string | null>(null)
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

  /** 创建独立警报；校验失败直接抛出，由调用方决定反馈方式。 */
  function submit(): void {
    const channels: AlertChannel[] = []
    for (const id of draft.channels) {
      if (id === 'in-app' || id === 'sound') channels.push(id)
    }
    if (channels.length === 0) throw new Error('至少选择一个推送渠道')
    const expiresAt = draft.expires === 'date' ? Date.parse(draft.expiresAt) : undefined
    if (expiresAt !== undefined && !(expiresAt > Date.now())) throw new Error('结束时间必须晚于当前时间')
    alerts.create({
      name: name.value.trim() || automaticName.value,
      definitionId: script.id,
      instrument: spec.instrument,
      period: draft.period,
      adjust: spec.adjust,
      inputs: { ...conditionInputs(), ...sessionInputs() },
      frequency: frequency.value.id,
      expiresAt,
      channels,
      message: '{{message}}',
    })
  }

  /** 多选集合的共享切换语义：再次点击已选项即取消。 */
  function toggle(target: 'channels' | 'weekdays', id: string): void {
    const values = draft[target]
    draft[target] = values.includes(id) ? values.filter((value) => value !== id) : [...values, id]
  }

  /** 菜单只分发稳定选项 ID，草稿保留脚本对应的定义。 */
  function selectCondition(id: string): void {
    const option = conditions.find((item) => item.id === id)
    if (option) draft.condition = option
  }

  /** 选择频率，同时更新该选项的表单说明。 */
  function selectFrequency(id: string): void {
    const option = FREQUENCIES.find((item) => item.id === id)
    if (option) frequency.value = option
  }

  return {
    draft, name, conditions, sessions, periodOptions, frequency,
    frequencies: FREQUENCIES, weekdays: WEEKDAYS, channels: CHANNELS,
    input, selectCondition, selectFrequency, toggle, submit,
  }
}
