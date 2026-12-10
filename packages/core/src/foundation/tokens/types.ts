/**
 * Design token contract — the typed surface every theme must satisfy.
 *
 * Tokens are **semantic** (named by role: `candleUpBody`, not by value:
 * `green500`). Themes are concrete `Record<TokenKey, string>` objects
 * conforming to {@link Theme}. Two presets ship: {@link lightTheme}
 * and {@link darkTheme}. Consumers compose their own theme by spreading
 * a preset and overriding the keys they care about.
 *
 * Rationale: TradingView's customisation surface is ad-hoc settings
 * sprawl. A token contract is the foundation for (1) a coherent default
 * look, (2) a no-code theme editor, (3) visual regression baselines,
 * and (4) WCAG audits that run in CI.
 *
 * Scope of v1: chart-visible roles only. We do **not** ship UI-chrome
 * tokens (button colors, modal background, etc.) — those live with the
 * host app. The contract is the chart canvas surface.
 */

import type { ScriptColorAlias } from '@363045841yyt/klinechart-plot-contracts'

/**
 * Concrete color value. Always a CSS color string — `#rrggbb`, `#rrggbbaa`,
 * `rgb(...)`, `rgba(...)`, or named CSS color. Themes typically use 6- or
 * 8-digit hex for renderer-friendly parsing.
 */
export type ColorValue = string

/**
 * CSS length. Always a string with a unit (`'8px'`, `'0.5rem'`, `'1.25em'`).
 * Renderers parse with the host CSSOM; bench-time renderers may use a
 * px-only fast path.
 */
export type CssLength = string

/**
 * CSS duration string (`'120ms'`, `'0.2s'`). For motion tokens.
 */
export type CssDuration = string

/**
 * CSS easing function (`'ease-out'`, `'cubic-bezier(0.4, 0, 0.2, 1)'`).
 */
export type CssEasing = string

/**
 * Indicator palette. Ten distinguishable colors for overlay/separate-pane
 * indicators (MA1, MA2, ..., MA10). The palette is *qualitative* — perceptual
 * distance optimised for category distinction, not for ordinal scale. WCAG
 * AA contrast against both light- and dark-pane backgrounds.
 */
export interface IndicatorPalette {
  readonly i1: ColorValue
  readonly i2: ColorValue
  readonly i3: ColorValue
  readonly i4: ColorValue
  readonly i5: ColorValue
  readonly i6: ColorValue
  readonly i7: ColorValue
  readonly i8: ColorValue
  readonly i9: ColorValue
  readonly i10: ColorValue
  readonly indicatorAtr: ColorValue
}

/**
 * 脚本 `Color` 枚举别名的主题取值。
 *
 * 键集合直接取自 plot-contracts 的别名联合：每个别名都必须有值，多一个少一个
 * 都会在编译期暴露。脚本写入别名，宿主在投影渲染状态时换成这里的色值。
 */
export type ScriptColorPalette = Record<ScriptColorAlias, ColorValue>

/**
 * Semantic color roles every renderable surface element claims.
 *
 * "Up" / "Down" is the bull / bear axis. We deliberately do **not**
 * call them green / red — Asian markets use the opposite convention
 * and the token must let that flip with a single override.
 */
/**
 * Text colors — importance levels for UI labels & annotations.
 */
export interface TextColors {
  readonly primary: ColorValue
  readonly secondary: ColorValue
  readonly tertiary: ColorValue
  readonly weak: ColorValue
  readonly white: ColorValue
}

/**
 * Price accent colors — tick highlights, last-price marker, etc.
 * The main up/down body colors live on the top-level ColorTokens
 * (candleUpBody / candleDownBody); this group covers extras.
 */
export interface PriceColors {
  readonly lastPrice: ColorValue
}

/**
 * Tag / label background colours — toolbar buttons, active states.
 */
export interface TagBgColors {
  readonly white: ColorValue
  readonly lightGray: ColorValue
  readonly pureWhite: ColorValue
  readonly transparent: ColorValue
  readonly active: ColorValue
  readonly activeHover: ColorValue
  readonly hover: ColorValue
}

/**
 * Border / stroke colours for UI chrome.
 */
export interface BorderColors {
  readonly dark: ColorValue
  readonly medium: ColorValue
  readonly light: ColorValue
  readonly separator: ColorValue
  readonly button: ColorValue
  readonly chart: ColorValue
}

/** Moving-average line colours (MA5 / MA10 / MA20 / MA30 / MA60). */
export interface MAColors {
  readonly ma5: ColorValue
  readonly ma10: ColorValue
  readonly ma20: ColorValue
  readonly ma30: ColorValue
  readonly ma60: ColorValue
}

/** Bollinger Bands stroke & fill colours. */
export interface BOLLColors {
  readonly upper: ColorValue
  readonly middle: ColorValue
  readonly lower: ColorValue
  readonly bandFill: ColorValue
}

/** MACD indicator colours. */
export interface MACDColors {
  readonly dif: ColorValue
  readonly dea: ColorValue
  readonly barUp: ColorValue
  readonly barUpLight: ColorValue
  readonly barDown: ColorValue
  readonly barDownLight: ColorValue
}

/** RSI indicator colours. */
export interface RSIColors {
  readonly rsi1: ColorValue
  readonly rsi2: ColorValue
  readonly rsi3: ColorValue
  readonly guide: ColorValue
}

/** CCI indicator colours. */
export interface CCIColors {
  readonly cci: ColorValue
  readonly overbought: ColorValue
  readonly oversold: ColorValue
}

/** KDJ / Stochastic indicator colours. */
export interface KDJColors {
  readonly k: ColorValue
  readonly d: ColorValue
  readonly j: ColorValue
  readonly guide: ColorValue
}

/** MOM (Momentum) indicator colours. */
export interface MOMColors {
  readonly mom: ColorValue
  readonly zero: ColorValue
}

/** WMSR (Williams %R) indicator colours. */
export interface WMSRColors {
  readonly wmsr: ColorValue
  readonly overbought: ColorValue
  readonly oversold: ColorValue
  readonly guide: ColorValue
}

/** 通用副图零轴等参考线颜色。 */
export interface ReferenceLineColors {
  readonly neutral: ColorValue
}

/** KST (Know Sure Thing) indicator colours. */
export interface KSTColors {
  readonly kst: ColorValue
  readonly signal: ColorValue
}

/** EXPMA (Exponential MA) indicator colours. */
export interface EXPMAColors {
  readonly fast: ColorValue
  readonly slow: ColorValue
}

/** ENE (Envelope) indicator colours. */
export interface ENEColors {
  readonly upper: ColorValue
  readonly middle: ColorValue
  readonly lower: ColorValue
}

/** Ichimoku (一目均衡表) indicator colours. */
export interface IchimokuColors {
  readonly tenkan: ColorValue
  readonly kijun: ColorValue
  readonly spanA: ColorValue
  readonly spanB: ColorValue
  readonly chikou: ColorValue
}

/** Fibonacci retracement indicator colours. */
export interface FibColors {
  readonly l618: ColorValue
  readonly l786: ColorValue
}

/** GMMA (Guernsey Multiple Moving Average) indicator colours. */
export interface GMMAColors {
  readonly g8: ColorValue
  readonly g10: ColorValue
  readonly g50: ColorValue
  readonly g60: ColorValue
}

/** Pivot Points indicator colours. */
export interface PivotColors {
  readonly resistance: ColorValue
}

/** Generic label colours (tooltip-like overlays). */
export interface LabelColors {
  readonly bg: ColorValue
  readonly text: ColorValue
}

/** Last-price marker label colours. */
export interface LastPriceLabelColors {
  readonly bg: ColorValue
}

/**
 * 足迹图横条与叠印数字的专用配色。
 * 使用独立红/灰约定（Bid 红、Ask 中性灰），不随 K 线涨跌方向翻转。
 * 命名为 footprintCell 以区别于既有的涨跌方向 token（footprintBid / footprintAsk）。
 */
export interface FootprintCellColors {
  /** 主动卖（Bid）横条颜色。 */
  readonly bid: ColorValue
  /** 主动买（Ask）横条颜色。 */
  readonly ask: ColorValue
  /** 横条内叠印数字的可读文字颜色。 */
  readonly text: ColorValue
}

/**
 * 成交量分布（Volume Profile）专用配色。
 * 参考 TradingView 的分档：价值区内的横条与价值区外的横条使用两套颜色，
 * POC 与 VAH/VAL 各有独立线色。
 */
export interface VolumeProfileColors {
  /** 价值区外的上涨成交量横条颜色。 */
  readonly up: ColorValue
  /** 价值区外的下跌成交量横条颜色。 */
  readonly down: ColorValue
  /** 价值区内的上涨成交量横条颜色。 */
  readonly valueAreaUp: ColorValue
  /** 价值区内的下跌成交量横条颜色。 */
  readonly valueAreaDown: ColorValue
  /** 活动期价值区的低透明度底色；与直方条分离，避免遮挡 K 线。 */
  readonly valueAreaBand: ColorValue
  /** POC（成交最密集价位）横线颜色。 */
  readonly pointOfControl: ColorValue
  /** 价值区上边界（VAH）横线颜色。 */
  readonly valueAreaHigh: ColorValue
  /** 价值区下边界（VAL）横线颜色。 */
  readonly valueAreaLow: ColorValue
  /** 分布图背景框颜色。 */
  readonly boxBackground: ColorValue
}

/** 通用 UI 颜色：表面、输入、边框、文字与状态色，框架与业务组件共用。 */
export interface UiColors {
  readonly background: ColorValue
  readonly surface: ColorValue
  /** 图表周围的工作区背景：标题栏、工具栏、侧边栏与面板外壳。 */
  readonly surroundBackground: ColorValue
  /** 活动标签的填充：与标题栏同色，边界只由栏内 SVG 轮廓负责。 */
  readonly tabActiveBackground: ColorValue
  /** 一般提示与说明区域的背景，不表示警告、错误或交互强调。 */
  readonly noticeBackground: ColorValue
  /** 输入区域的常驻背景，包含组合式数值输入框。 */
  readonly inputBackground: ColorValue
  readonly card: ColorValue
  readonly input: ColorValue
  /** 浮层菜单与弹层表面：比 input 抬高一级，避免在深色图表背景上失去层次。 */
  readonly popover: ColorValue
  readonly hover: ColorValue
  /** 列表、菜单与导航的当前项底色；低强调常驻层，不是控件开关的按下态。 */
  readonly selected: ColorValue
  /** 控件开启态的反相强调底：左工具栏当前工具与价格轴 A/L 共用。 */
  readonly active: ColorValue
  /** active 底色上的文字与图标；与底保持正文级对比度。 */
  readonly onActive: ColorValue
  /** 品牌标记的 tonal 容器（应用图标这类标记专用），不承担交互态。 */
  readonly brandSurface: ColorValue
  /** 品牌标记容器上的图形色，满足非文本 3:1。 */
  readonly brandOn: ColorValue
  /** 轻强调底：说明框、标签胶囊、hover 强调；中性透明层，不跟随 accent。 */
  readonly highlight: ColorValue
  /** 文本选区底（编辑器 selection），比 highlight 强一档。 */
  readonly selection: ColorValue
  /** box-shadow 聚焦环颜色；满足非文本对比度，组件不得用 accent 百分比现算。 */
  readonly focusRing: ColorValue
  readonly border: ColorValue
  readonly borderStrong: ColorValue
  readonly text: ColorValue
  readonly textSoft: ColorValue
  readonly muted: ColorValue
  readonly accent: ColorValue
  readonly accentStrong: ColorValue
  readonly focus: ColorValue
  readonly warningBackground: ColorValue
  readonly warningBorder: ColorValue
  readonly warningText: ColorValue
  readonly warningStrong: ColorValue
  readonly dangerBackground: ColorValue
  readonly dangerBorder: ColorValue
  readonly dangerText: ColorValue
  readonly success: ColorValue
  readonly warning: ColorValue
  readonly danger: ColorValue
  readonly neutral: ColorValue
  readonly onAccent: ColorValue
  /** 非确认（次级）按钮的文字色，如取消、重置。 */
  readonly secondaryButtonText: ColorValue
  /** 开关 on 态轨道；浅色中性灰，深色交互灰蓝。 */
  readonly switchOn: ColorValue
  /** 开关 off 态轨道；与白色圆钮保持非文本对比。 */
  readonly switchOff: ColorValue
  /** 开关圆钮；两个主题统一白色。 */
  readonly switchThumb: ColorValue
  /** 交互控件（chip、trigger 等）的默认底色。 */
  readonly controlBackground: ColorValue
}

/** Agent 专属颜色仅定义控件、消息与遮罩；通用界面角色统一消费 UiColors。 */
export interface AgentColors {
  /** Composer 内模型和思考力度选择器共用的底色与交互底色。 */
  readonly composerControlBackground: ColorValue
  readonly composerControlHover: ColorValue
  readonly userMessage: ColorValue
  readonly backdrop: ColorValue
  readonly panelShadow: ColorValue
}

export interface ColorTokens {
  // Chart-wide background + foreground
  readonly background: ColorValue
  readonly foreground: ColorValue
  readonly chartBackground: ColorValue
  /** 图例遮罩：画布色 + 20% 透明，压淡图例文字背后的蜡烛与网格。 */
  readonly legendBackground: ColorValue
  // 浮层表面：下拉菜单、弹出菜单等需要与承载表面区分的无边框容器。
  readonly floatingSurface: ColorValue
  /** 图表底部导航按钮的常驻底色。 */
  readonly chartNavigationBackground: ColorValue

  // Candle / OHLC bar
  readonly candleUpBody: ColorValue
  readonly candleUpBorder: ColorValue
  readonly candleUpWick: ColorValue
  readonly candleDownBody: ColorValue
  readonly candleDownBorder: ColorValue
  readonly candleDownWick: ColorValue
  readonly candleDojiBorder: ColorValue

  // Performance values shown outside candle rendering
  readonly performancePositive: ColorValue
  readonly performanceNegative: ColorValue
  readonly performanceNeutral: ColorValue

  // Volume bars (paired with candle bull/bear)
  readonly volumeUp: ColorValue
  readonly volumeDown: ColorValue
  readonly volumeNeutral: ColorValue

  // Price + time axes
  readonly axisText: ColorValue
  readonly axisLine: ColorValue
  readonly axisTick: ColorValue

  // Grid
  readonly gridMajor: ColorValue
  readonly gridMinor: ColorValue
  /** 交易日分隔线：日线以下周期在相邻交易日交界处绘制的虚线。 */
  readonly tradingDaySeparator: ColorValue

  // Crosshair
  readonly crosshairLine: ColorValue
  readonly crosshairLabelBg: ColorValue
  readonly crosshairLabelText: ColorValue

  // Selection / hover
  readonly selectionFill: ColorValue
  readonly selectionStroke: ColorValue

  // Tooltip / legend
  readonly tooltipBg: ColorValue
  readonly tooltipText: ColorValue
  readonly tooltipBorder: ColorValue

  // Footprint / heatmap / volume profile (specialised components)
  readonly heatmapColdest: ColorValue
  readonly heatmapHottest: ColorValue
  /** 足迹图横条与数字的专用配色；使用独立红/灰约定，不随涨跌方向翻转。 */
  readonly footprintCell: FootprintCellColors
  /** 成交量分布横条、POC 与价值区配色。 */
  readonly volumeProfile: VolumeProfileColors

  // Alerts
  readonly alertActive: ColorValue
  readonly alertTriggered: ColorValue
  readonly alertMuted: ColorValue

  // Time-share (分时图) specific colors
  readonly timeSharePriceLine: ColorValue
  readonly timeShareAvgLine: ColorValue
  readonly timeShareAreaUp: ColorValue
  readonly timeShareAreaDown: ColorValue
  readonly timeSharePreClose: ColorValue
  readonly timeShareVolume: ColorValue

  // Anchored VWAP / MTF overlay accents
  readonly avwapLine: ColorValue
  readonly avwapBand: ColorValue
  readonly mtfOverlay: ColorValue

  // Indicator palette (composes ColorTokens)
  readonly palette: IndicatorPalette

  // 脚本 Color 枚举别名的主题取值
  readonly scriptPalette: ScriptColorPalette

  // ── Legacy indicator colours (from engine/theme/colors) ──
  readonly text: TextColors
  readonly price: PriceColors
  readonly tagBg: TagBgColors
  readonly border: BorderColors
  readonly ma: MAColors
  readonly boll: BOLLColors
  readonly macd: MACDColors
  readonly rsi: RSIColors
  readonly cci: CCIColors
  readonly kdj: KDJColors
  readonly mom: MOMColors
  readonly wmsr: WMSRColors
  readonly kst: KSTColors
  readonly expma: EXPMAColors
  readonly ene: ENEColors
  readonly ichimoku: IchimokuColors
  readonly fib: FibColors
  readonly gmma: GMMAColors
  readonly pivot: PivotColors
  readonly label: LabelColors
  readonly lastPriceLabel: LastPriceLabelColors
  readonly referenceLine: ReferenceLineColors
  readonly wmsrGrid: ColorValue
  readonly ui: UiColors
  readonly agent: AgentColors
}

/**
 * Spatial rhythm. All tokens are CSS length strings with units; renderers
 * parse to px at apply time. The progression is a 4-px base scale that
 * scales linearly up to 32px, then doubles.
 */
export interface SpacingTokens {
  readonly none: CssLength // '0'
  readonly xxs: CssLength // '2px'
  readonly xs: CssLength // '4px'
  readonly sm: CssLength // '8px'
  readonly md: CssLength // '12px'
  readonly lg: CssLength // '16px'
  readonly xl: CssLength // '24px'
  readonly xxl: CssLength // '32px'
  readonly xxxl: CssLength // '64px'
}

/**
 * Typography stack. Renderers compose a font shorthand from these.
 */
export interface TypographyTokens {
  readonly fontFamily: string // 界面字体栈，优先使用随包的 HarmonyOS Sans
  readonly fontFamilyMono: string // JetBrains Mono first, for code / numeric content
  readonly fontSizeSm: CssLength // '10px' (axis ticks)
  readonly fontSizeMd: CssLength // '12px' (default body)
  readonly fontSizeLg: CssLength // '14px' (legends)
  readonly lineHeightTight: number // 1.2
  readonly lineHeightStandard: number // 1.4
}

// ---------------------------------------------------------------------------
// Design tokens v2 foundation. Source: `dtcg/foundation/*.tokens.json` plus the
// per-mode `elevation` / `brand.accentText` in `dtcg/scheme/*.tokens.json`.
// Each value's research basis is in its DTCG `$description`.
// CSS names flatten the path: `radius.sm` → `--klc-radius-sm`,
// `text.label.13.fontSize` → `--klc-text-label-13-font-size`.
// ---------------------------------------------------------------------------

/** Radius scale. A nested element uses `parent − inset`, clamped to ≥ 0. */
export interface RadiusTokens {
  readonly 0: CssLength
  readonly xs: CssLength
  readonly sm: CssLength
  readonly md: CssLength
  readonly lg: CssLength
  readonly xl: CssLength
  readonly full: CssLength
}

/** One step of the type scale. `letterSpacing` is in `em`. */
export interface TextStyleTokens {
  readonly fontSize: CssLength
  /** px for UI sizes; a unitless ratio for display sizes (72 → 0.9). */
  readonly lineHeight: CssLength | number
  readonly letterSpacing: CssLength
  /** Existing weight keys resolve to the shared font role. */
  readonly fontWeight?: number
}

export type TextScaleStep = 12 | 13 | 14 | 16 | 20 | 24 | 32 | 48 | 72
export type TextLabelStep = 12 | 13 | 14 | 16 | 20
export type TextCopyStep = 12 | 13 | 14 | 16 | 20 | 24

/** Type scale plus the label (single-line) and copy (multi-line) roles. */
export interface TextTokens extends Readonly<Record<TextScaleStep, TextStyleTokens>> {
  /** 11px is allowed only in mono / tabular contexts (axis ticks, meta). */
  readonly '11Mono': TextStyleTokens
  readonly label: Readonly<Record<TextLabelStep, TextStyleTokens>>
  readonly copy: Readonly<Record<TextCopyStep, TextStyleTokens>>
  /** Default `font-variant-numeric` for numeric UI: `tabular-nums`. */
  readonly numeric: string
}

export type SpaceStep = 2 | 4 | 8 | 12 | 16 | 24 | 32 | 40 | 48 | 64 | 80 | 96 | 160

/** Spacing scale on an 8px mini-unit. The legacy {@link SpacingTokens} is unchanged. */
export type SpaceTokens = Readonly<Record<SpaceStep, CssLength>>

/** Control / row heights per density, plus minimum hit areas. */
export interface DensityTokens {
  readonly compact: CssLength
  readonly default: CssLength
  readonly comfortable: CssLength
  readonly touch: CssLength
  readonly hitTarget: CssLength
  readonly hitTargetTouch: CssLength
}

/** `box-shadow` values. Light: shadow + hairline. Dark: lighter surfaces first, soft shadow. */
export interface ElevationTokens {
  readonly 1: string
  readonly 2: string
  readonly 3: string
  readonly hairline: string
  /** 布局内的抬升面（Composer、常驻卡片）：顶部受光线 + 0.5px 环 + 两层软阴影，比菜单低一级。 */
  readonly raised: string
}

/** The product's only motion scale. Chart interactions and keyboard actions stay at `dur[0]`. */
export interface FoundationMotionTokens {
  readonly ease: {
    readonly standard: CssEasing
    readonly out: CssEasing
    readonly inOut: CssEasing
    readonly drawer: CssEasing
    readonly expo: CssEasing
  }
  readonly dur: {
    readonly 0: CssDuration
    readonly press: CssDuration
    readonly fast: CssDuration
    readonly base: CssDuration
    readonly slow: CssDuration
    readonly sheet: CssDuration
    readonly toast: CssDuration
  }
  readonly stagger: CssDuration
  readonly loaderDelay: CssDuration
  readonly loaderMin: CssDuration
  /** Price-update flash; off under `prefers-reduced-motion`. */
  readonly flash: CssDuration
  /** Price-update fade after the flash; off under `prefers-reduced-motion`. */
  readonly fade: CssDuration
}

/** Named stacking layers, lowest to highest. */
export interface ZIndexTokens {
  readonly base: number
  readonly chartOverlay: number
  readonly sticky: number
  readonly dropdown: number
  readonly popover: number
  readonly modal: number
  readonly toast: number
  readonly tooltip: number
}

/** Viewport breakpoints. Custom properties cannot be used in `@media`; read them from JS. */
export interface BreakpointTokens {
  readonly sm: CssLength
  readonly md: CssLength
  readonly lg: CssLength
  readonly xl: CssLength
}

/** Brand accent (Instrument Cobalt). Never used for candles, volume or up/down. */
export interface BrandTokens {
  /** UI, focus ring, selection (≥ 3:1 on every surface). */
  readonly accent: ColorValue
  /** The accent as text on this mode's surfaces (≥ 4.5:1). */
  readonly accentText: ColorValue
}

/**
 * 随包自托管的字体族（不依赖宿主系统字体或 CDN）。
 * 值是完整 CSS 字体栈，可直接交给 `font-family` 或 Canvas `ctx.font`。
 */
export interface FontFamilyTokens {
  readonly ui: string
  readonly mono: string
  /** 品牌字体（Outfit），用于截图水印品牌字与图表角标。 */
  readonly brand: string
  /** 品牌字的中文回退（HarmonyOS Sans），用于截图水印里的中文品种名。 */
  readonly brandCjk: string
}

export interface FoundationTokens {
  readonly radius: RadiusTokens
  readonly text: TextTokens
  readonly space: SpaceTokens
  readonly density: DensityTokens
  readonly elevation: ElevationTokens
  readonly motion: FoundationMotionTokens
  readonly zIndex: ZIndexTokens
  readonly breakpoint: BreakpointTokens
  readonly brand: BrandTokens
  readonly fontFamily: FontFamilyTokens
  readonly fontWeight: Readonly<Record<keyof FontFamilyTokens, number>>
}

/**
 * Complete theme — the legacy color/spacing/typography families, plus the v2 foundation.
 *
 * `foundation` is optional so hand-built themes stay valid. The shipped
 * `lightTheme` / `darkTheme` leave it unset (their CSS output is the frozen
 * baseline); `resolveTheme()` attaches the mode's foundation tokens, which
 * carry motion.
 */
export interface Theme {
  readonly name: string
  readonly colors: ColorTokens
  readonly spacing: SpacingTokens
  readonly typography: TypographyTokens
  readonly foundation?: FoundationTokens
}

/**
 * Convenience: deep-Partial used for `mergeTheme(base, override)`.
 */
export type ThemeOverride = {
  readonly [K in keyof Theme]?: K extends 'name'
    ? string
    : NonNullable<Theme[K]> extends object
      ? Partial<NonNullable<Theme[K]>>
      : Theme[K]
}
