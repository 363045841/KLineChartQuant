/**
 * KCQ Hairline Precision 图标系统契约（零框架耦合 AST）。
 *
 * 设计纪律：
 * - 三档原生 1:1 物理像素网格：侧栏与专业绘图 `24×24`（`1.5px` 主笔触）、顶栏与通用控件 `18×18`（`1.35px` 主笔触）、微型折叠角标 `12×12`（`1.25px` 主笔触）；
 * - 三层光学景深材质：主结构实色轮廓 + 辅助刻度/内腔半透层（`op: 0.52`）+ 烟熏玻璃微面（`wash: true`），静止态即具备精密仪器立体感；
 * - 物理归位编排微动效：每个旋转/缩放部件显式声明视口锚点（`ox` / `oy`），悬停播放多部件错峰物理叙事并 100% 归位至标准几何态，杜绝穿模与常驻歪斜。
 */

/** 原生物理像素网格规格。 */
export type KlcIconGrid = 12 | 18 | 24

/** 八大语义域分类（对标 TradingView + Geist Icons + Lucide 全覆盖）。 */
export type KlcIconCategory =
  | 'drawing'
  | 'chart'
  | 'rail'
  | 'toolbar'
  | 'navigation'
  | 'actions'
  | 'dev'
  | 'status'

/**
 * 悬停与激活态唤醒的金融语义色通道（映射至官方 `--klc-color-*` 变量）。
 * `accent` 为主强调色占位，`sub` 为双色调伴随高光色占位，涨跌与危险色保持原生金融语义。
 */
export type KlcSemanticTone =
  | 'accent'
  | 'sub'
  | 'blue'
  | 'cyan'
  | 'gold'
  | 'up'
  | 'down'
  | 'violet'
  | 'indigo'
  | 'danger'

/** 可作为整枚图标主强调色的色调。 */
export type KlcAccentTone = Exclude<KlcSemanticTone, 'accent' | 'sub'>

/** 图标展示语义：semantic 参与唤醒态双色调与微动效；neutral 为静态单色指示图标。 */
export type KlcIconPresentation = 'semantic' | 'neutral'

/** 多部件编排归位微动效原语（严格遵循 `prefers-reduced-motion`）。 */
export type KlcMotionFx =
  /** 沿路径归一化 `pathLength="1"` 渐进绘出线条并定格于完整路径。 */
  | 'draw'
  /** 空心控制锚点环点击回弹（围绕圆心原位缩放，落点严格回到 1:1）。 */
  | 'node'
  /** 实心特征顶点脉冲回弹。 */
  | 'dot'
  /** 虚线参考轨单次行进。 */
  | 'flow'
  /** 垃圾桶盖垂直抬起微晃后平稳落回桶沿（严禁下切穿模）。 */
  | 'lid'
  /** 垃圾桶身配合桶盖轻微缓冲下沉回弹。 */
  | 'bin'
  /** 铃铛钟体绕顶轴阻尼摆动归位。 */
  | 'bell-dome'
  /** 铃舌滞后反向撞击摆动归位。 */
  | 'bell-clapper'
  /** 右上角角标/加号围绕自身中心原位弹出回弹（绝不绕画布中心公转）。 */
  | 'badge-pop'
  /** 六齿精密齿轮绕中心棘轮转动 60°（落点与原齿位 100% 重合）。 */
  | 'gear'
  /** 齿轮轴承内圈反向呼吸脉冲。 */
  | 'gear-core'
  /** 眼睑自然眨动归位。 */
  | 'eye-shell'
  /** 瞳孔随眨眼收缩再微扩对焦。 */
  | 'eye-pupil'
  /** 挂锁锁梁垂直弹起落锁。 */
  | 'shackle'
  /** 锁体承接落锁微震缓冲。 */
  | 'lock-body'
  /** 笔尖/橡皮/扳手绕前端轻巧书写运笔后归位。 */
  | 'write'
  /** 放大镜/取景框整体光学巡检对焦（镜框与手柄一体联动）。 */
  | 'search-scan'
  /** 前景图层/纸张向右下轻分后精确归位。 */
  | 'sheet-front'
  /** 背景图层/纸张向左上轻分后精确归位。 */
  | 'sheet-back'
  /** 多头阳线向上跳动脉冲归位。 */
  | 'bull'
  /** 空头阴线向下回撤脉冲归位。 */
  | 'bear'
  /** 右轴锚定筹码横条向右生长回弹（VRVP）。 */
  | 'bar-r'
  /** 左轴锚定筹码横条向左/右生长回弹（SVP / TPO / Footprint）。 */
  | 'bar-l'
  /** 买盘深度阶梯自底向上涌动回弹。 */
  | 'ob-bid'
  /** 卖盘深度阶梯错相起伏回弹。 */
  | 'ob-ask'
  /** 完整箭头/三角沿指向弹性前冲归位（箭杆与箭头整体联动不断裂）。 */
  | 'arrow-r'
  | 'arrow-l'
  | 'arrow-u'
  | 'arrow-d'
  | 'arrow-ur'
  | 'arrow-dr'
  /** 指针游标向左上目标轻移并轻点回弹。 */
  | 'cursor-tap'
  /** 下载托盘/底栏承接下压回弹。 */
  | 'tray'
  /** 撤销弧形箭头逆时针回拨归位。 */
  | 'arc-ccw'
  /** 重做弧形箭头顺时针快拨归位。 */
  | 'arc-cw'
  /** 星芒/太阳/闪电原位闪烁微旋归位。 */
  | 'twinkle'
  /** 四重对称十字/关闭绕中心 90° 棘轮旋转。 */
  | 'turn-90'
  /** 二重对称刷新双弧绕中心 180° 旋转同步。 */
  | 'spin-180'
  /** 雷达扇区/指针绕中心 360° 扫描一周归位。 */
  | 'sweep'
  /** 异步加载态连续旋转。 */
  | 'spin'

/** 叶子几何图元公共样式元数据。 */
export interface KlcNodeStyle {
  /** 线宽覆盖（缺省继承根 SVG 按网格设定的光学主笔触）。传 `0` 表示无描边纯面。 */
  readonly w?: number
  /** 常态透明度（如双层景深辅助结构 `0.52`）。 */
  readonly op?: number
  /** 虚线节奏（如 `'2 2'`）。 */
  readonly dash?: string
  /** 端点线帽覆盖。 */
  readonly cap?: 'round' | 'butt' | 'square'
  /** 折角连接覆盖。 */
  readonly join?: 'round' | 'miter'
  /** 悬停/激活态唤醒描边语义色。 */
  readonly strokeTone?: KlcSemanticTone
  /** 悬停/激活态唤醒填充语义色。 */
  readonly fillTone?: KlcSemanticTone
  /** 是否承载烟熏玻璃景深微面（常态 `10%` -> 唤醒 `20%`）。 */
  readonly wash?: boolean
  /** 是否为实心微点（`fill="currentColor" stroke="none"`）。 */
  readonly fillSolid?: boolean
  /** 子部件编排微动效标记。 */
  readonly fx?: KlcMotionFx
  /** 变换锚点 X（原生 viewBox 坐标系，渲染层换算为尺寸无关百分比）。 */
  readonly ox?: number
  /** 变换锚点 Y（原生 viewBox 坐标系，渲染层换算为尺寸无关百分比）。 */
  readonly oy?: number
  /** 编排序号：同一图标内的多部件按序号错峰进场。 */
  readonly stagger?: number
}

export interface KlcPathNode extends KlcNodeStyle {
  readonly tag: 'path'
  readonly d: string
}

export interface KlcCircleNode extends KlcNodeStyle {
  readonly tag: 'circle'
  readonly cx: number
  readonly cy: number
  readonly r: number
}

export interface KlcRectNode extends KlcNodeStyle {
  readonly tag: 'rect'
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
  readonly rx?: number
}

export interface KlcLineNode extends KlcNodeStyle {
  readonly tag: 'line'
  readonly x1: number
  readonly y1: number
  readonly x2: number
  readonly y2: number
}

export interface KlcPolygonNode extends KlcNodeStyle {
  readonly tag: 'polygon'
  readonly points: string
}

/** 叶子图元联合。 */
export type KlcIconLeafNode =
  | KlcPathNode
  | KlcCircleNode
  | KlcRectNode
  | KlcLineNode
  | KlcPolygonNode

/** 组合动效分组节点（保障桶盖+提手、箭杆+箭头、镜框+手柄等复合部件一体运动不断裂）。 */
export interface KlcGroupNode {
  readonly tag: 'g'
  readonly fx?: KlcMotionFx
  readonly ox?: number
  readonly oy?: number
  readonly stagger?: number
  readonly children: readonly KlcIconLeafNode[]
}

/** 图标 AST 节点。 */
export type KlcIconNode = KlcIconLeafNode | KlcGroupNode

/** 单枚图标完整规格声明。 */
export interface KlcIconSpec {
  readonly id: string
  readonly label: string
  readonly category: KlcIconCategory
  readonly grid: KlcIconGrid
  readonly nodes: readonly KlcIconNode[]
  /** 整枚图标的主强调色；缺省时由精修阶段按图元权重推断。 */
  readonly accent?: KlcAccentTone
  /** 展示语义；缺省为 semantic。neutral 图标不参与按钮唤醒变色与动效。 */
  readonly presentation?: KlcIconPresentation
}
