/**
 * 通用设置契约：声明“有哪些字段”，不关心字段属于图元、指标还是图表。
 *
 * 数据流只有一条：
 * 1. 领域对象声明 SettingsSchema；
 * 2. 渲染层按 field.path 读取当前值、按 kind 选择控件；
 * 3. 用户编辑只产生 SettingsPatch；
 * 4. 领域绑定在数据流顶端校验并一次性写入。
 *
 * 渲染层不得再为某个具体对象写分支；领域层也不得把控件信息混进业务模型。
 */

/** 标量设置值；数组类值（档位、点位）由对应 kind 的领域适配器解释。 */
export type SettingValue = string | number | boolean

/** 设置控件类型；新增控件只在这里登记，渲染层集中实现一次。 */
export type SettingKind =
  | 'boolean'
  | 'number'
  | 'select'
  | 'color'
  | 'text'
  | 'textarea'
  | 'lineStyle'
  | 'levelList'
  | 'labels'
  | 'points'
  | 'timeframe'

/** 下拉选项；显示文案与存储值分离。 */
export interface SettingOption {
  readonly value: string
  readonly label: string
}

/** 一个显示条件：另一个路径的当前值命中 in 中任一值。 */
export interface SettingCondition {
  readonly path: string
  readonly in: readonly SettingValue[]
}

/** 单个设置字段的完整声明。 */
export interface SettingField {
  /** 目标对象上的点路径；根字段直接用键名。 */
  readonly path: string
  readonly label: string
  readonly kind: SettingKind
  /** 页签；缺省归入渲染层的默认页。 */
  readonly tab?: string
  /** 页签内的分组标题。 */
  readonly group?: string
  /** 所有条件都满足时显示；只影响编辑入口，不删除值。 */
  readonly when?: readonly SettingCondition[]
  readonly tooltip?: string
  readonly placeholder?: string
  /** 文本输入是否按密码显示；值仍由领域绑定处理。 */
  readonly secret?: boolean
  /** 文本/文本域的提交时机；缺省 live。 */
  readonly commit?: 'live' | 'blur'
  readonly options?: readonly SettingOption[]
  readonly min?: number
  readonly max?: number
  readonly step?: number
  /** levelList：比例是否允许编辑。 */
  readonly ratioEditable?: boolean
  /** 是否进入模板/工具默认值快照；缺省 true。 */
  readonly persistable?: boolean
  /** 是否参与多选批量编辑；缺省 true。 */
  readonly batchable?: boolean
}

/** 一组设置的声明。 */
export interface SettingsSchema {
  readonly fields: readonly SettingField[]
}

/** 按路径索引的当前值；值类型由字段的 kind 决定。 */
export type SettingsValues = Readonly<Record<string, unknown>>

/** 一次编辑提交的补丁；只携带用户实际改动的路径。 */
export type SettingsPatch = Readonly<Record<string, unknown>>

/** 多选中某个字段取值不一致的哨兵。 */
export const MIXED = Symbol('settings.mixed')
export type Mixed = typeof MIXED

/** 页签声明；由字段顺序推导，不在领域层重复维护。 */
export interface SettingsTab {
  readonly id: string
  readonly label: string
}
