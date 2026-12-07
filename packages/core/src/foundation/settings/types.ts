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
  | 'positionLevels'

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

/** 档位列表的编辑布局：cells 为多列紧凑网格，rows 为逐行全宽编辑。 */
export type LevelListLayout = 'cells' | 'rows'

/** 档位列表的编辑能力；比例始终可编辑，标签能力与布局由形状声明。 */
export interface LevelListEditor {
  readonly labelEditable: boolean
  readonly layout: LevelListLayout
}

/** levelList 字段的强类型：编辑能力与字段类型一起声明。 */
export type LevelListSettingField = SettingField & {
  readonly kind: 'levelList'
  readonly level: LevelListEditor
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
  /** 仅在对数价格轴下可用；读取侧据此禁用字段，形状参数据此归零。 */
  readonly requiresLogScale?: boolean
  /** 运行时不可编辑；由读取侧按当前轴状态标记，声明里不写死。 */
  readonly disabled?: boolean
  readonly tooltip?: string
  readonly placeholder?: string
  /** 文本输入是否按密码显示；值仍由领域绑定处理。 */
  readonly secret?: boolean
  readonly options?: readonly SettingOption[]
  readonly min?: number
  readonly max?: number
  readonly step?: number
  /** levelList 必填：比例/标签能力与网格布局。 */
  readonly level?: LevelListEditor
  /** 是否进入模板/工具默认值快照；缺省 true。 */
  readonly persistable?: boolean
  /** 是否参与多选批量编辑；缺省 true。 */
  readonly batchable?: boolean
  /** 可持久化的设置投影，由复合编辑器编辑，无需独立控件。 */
  readonly templateOnly?: boolean
}

/** 一组设置的声明。 */
export interface SettingsSchema {
  readonly fields: readonly SettingField[]
  /** 一键写入多个路径的预设；由 UI 渲染成动作，不保存状态。 */
  readonly presets?: readonly SettingsPreset[]
}

/** 命名预设：一次点击把一组路径写成确定值，历史仍按一次 patch 提交。 */
export interface SettingsPreset {
  readonly id: string
  readonly label: string
  /** 出现的页签；缺省不限制。 */
  readonly tab?: string
  readonly patch: SettingsPatch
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
