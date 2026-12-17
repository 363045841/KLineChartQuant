// 生成文件：由 `pnpm tokens:build` 从 src/foundation/tokens/dtcg/scheme/dark.tokens.json 生成，请勿手改。
/**
 * Dark theme — paired with {@link lightTheme}.
 *
 * Color choices:
 *
 *   - Background = #0E1116 (deep but not pure black — pure black creates
 *     halation around bright lines on OLED).
 *   - Bull = green (#089981) — 4.97:1 contrast on the dark background
 *     (passes WCAG AA for non-text).
 *   - Bear = red (#f23645) — 4.55:1 contrast.
 *   - Grid is barely visible (1.2:1 over background) so it never competes
 *     with the data.
 *   - Indicator palette is the same Okabe-Ito set but with the few hues
 *     that need a brightness bump on dark background pre-tuned.
 *
 * Same shape as light — only values change. The parity test in
 * `__tests__/themes.test.ts` enforces this.
 */

import { darkInterfaceColors } from './interface-colors.js'
import { spacing, typography } from './theme-base.js'
import type { Theme } from './types.js'

export const darkTheme: Theme = {
  name: 'dark',
  spacing,
  typography,
  colors: {
    background: darkInterfaceColors.background,
    foreground: darkInterfaceColors.text,
    chartBackground: darkInterfaceColors.background,
    legendBackground: '#151619CC', // = chartBackground at alpha 0xCC：图例文字背后的画布色遮罩。
    floatingSurface: darkInterfaceColors.surface,
    chartNavigationBackground: darkInterfaceColors.controlBackground,
    candleUpBody: '#089981',
    candleUpBorder: '#089981',
    candleUpWick: '#089981',
    candleDownBody: '#f23645',
    candleDownBorder: '#f23645',
    candleDownWick: '#f23645',
    candleDojiBorder: '#8A8F98',
    performancePositive: '#22AB94',
    performanceNegative: '#FF6464',
    performanceNeutral: '#9AA0A6',
    volumeUp: '#22D69B66',
    volumeDown: '#FF646466',
    volumeNeutral: '#FFFFFF66',
    axisText: darkInterfaceColors.muted,
    axisLine: darkInterfaceColors.border,
    axisTick: darkInterfaceColors.border,
    gridMajor: '#24272E',
    gridMinor: '#1D2026',
    tradingDaySeparator: '#4A9EFF',
    crosshairLine: '#686C72',
    crosshairLabelBg: darkInterfaceColors.controlBackground, // 深色下用中灰而非近白，避免标签在轴上形成刺眼亮块；文字取浅色保证对比度。
    crosshairLabelText: darkInterfaceColors.text,
    selectionFill: '#4A9EFF33',
    selectionStroke: '#4A9EFF',
    tooltipBg: darkInterfaceColors.surface,
    tooltipText: darkInterfaceColors.text,
    tooltipBorder: darkInterfaceColors.border,
    heatmapColdest: '#0E1116',
    heatmapHottest: '#80B7FF',
    // 足迹图专用红/灰配色：Bid 红、Ask 中性灰，不随涨跌约定翻转。
    footprintCell: {
      bid: '#d64b4b',
      ask: '#929292',
      text: '#eeeeee',
    },
    // 成交量分布：价值区外用同一中灰的两档透明度区分涨/跌（深色背景下更亮的一档表示下跌），价值区内分上涨/下跌两色；POC 使用中性低饱和参考线，不占用涨跌/告警语义，VAH/VAL 为价值区边界。
    volumeProfile: {
      up: '#9E9E9E59',
      down: '#9E9E9E99',
      valueAreaUp: '#4A9EFFB3',
      valueAreaDown: '#E8C15AB3',
      valueAreaBand: '#4A9EFF24',
      pointOfControl: '#DCE0E8D9',
      valueAreaHigh: '#4A9EFF99',
      valueAreaLow: '#4A9EFF99',
      boxBackground: '#FFFFFF14',
    },
    alertActive: '#4A9EFF',
    alertTriggered: '#FFA94D',
    alertMuted: '#6B727A',
    avwapLine: '#A78BFA',
    avwapBand: '#A78BFA33',
    mtfOverlay: '#38BDF8',
    timeSharePriceLine: '#60A5FA',
    timeShareAvgLine: '#FBBF24',
    timeShareAreaUp: 'rgba(34, 214, 155, 0.20)',
    timeShareAreaDown: 'rgba(255, 100, 100, 0.20)',
    timeSharePreClose: '#9CA3AF',
    timeShareVolume: '#60A5FA',
    palette: {
      // Same hue ordering as light theme; values tuned for dark BG.
      // blue (brightened)
      i1: '#4A9EFF',
      i2: '#FFB95A', // amber
      i3: '#22D69B', // teal-green
      i4: '#E879BA', // pink
      i5: '#FF8848', // burnt orange
      i6: '#7DD3FC', // sky
      i7: '#FCE96A', // yellow
      i8: '#A78BFA', // purple
      i9: '#60A5FA', // blue
      i10: '#9AA0A6', // neutral gray
      indicatorAtr: '#F59E0B',
    },
    // 脚本 Color 枚举别名的主题取值。18 个别名按深色画布单独调亮度，与 chartBackground 的非文字对比度均不低于 3:1；脚本侧只写别名，具体色值由宿主解析。
    scriptPalette: {
      red: '#E7766D', // 红
      deepOrange: '#EE752E', // 深橙
      orange: '#E27E0C', // 橙
      amber: '#BF9005', // 琥珀
      yellow: '#AA9809', // 黄
      lime: '#84A329', // 青柠
      lightGreen: '#6AA73F', // 浅绿
      green: '#32AD51', // 绿
      teal: '#18AA99', // 蓝绿
      cyan: '#1AA6B9', // 青
      lightBlue: '#13A0E6', // 浅蓝
      blue: '#4D9AF1', // 蓝
      indigo: '#8692E1', // 靛蓝
      purple: '#BC80DA', // 紫
      pink: '#EA6DA3', // 粉
      brown: '#B78F78', // 棕
      blueGray: '#859AAA', // 蓝灰
      gray: '#989898', // 灰
      foreground: darkInterfaceColors.text, // 前景：深色主题为浅色文字
    },
    // ── Legacy indicator colours (from engine/theme/colors) ──
    text: {
      primary: darkInterfaceColors.text,
      secondary: darkInterfaceColors.muted,
      tertiary: darkInterfaceColors.textSoft,
      weak: 'hsl(210, 5%, 45%)',
      white: 'rgba(255, 255, 255, 0.95)',
    },
    price: {
      lastPrice: 'rgba(230, 100, 115, 0.95)',
    },
    tagBg: {
      white: darkInterfaceColors.surface,
      lightGray: 'rgba(29, 31, 36, 0.92)',
      pureWhite: darkInterfaceColors.card,
      transparent: 'transparent',
      active: darkInterfaceColors.accent,
      activeHover: darkInterfaceColors.accentStrong,
      hover: darkInterfaceColors.hover,
    },
    border: {
      dark: 'rgba(255, 255, 255, 0.15)',
      medium: 'rgba(255, 255, 255, 0.12)',
      light: 'rgba(255, 255, 255, 0.08)',
      separator: 'rgba(255, 255, 255, 0.10)',
      button: darkInterfaceColors.borderStrong,
      chart: darkInterfaceColors.border,
    },
    ma: {
      ma5: '#e8590c',
      ma10: '#0891b2',
      ma20: '#2563eb',
      ma30: '#2f9e44',
      ma60: '#ae3ec9',
    },
    boll: {
      upper: 'rgba(200, 60, 60, 1)',
      middle: 'rgba(90, 140, 255, 1)',
      lower: 'rgba(50, 170, 60, 1)',
      bandFill: 'rgba(120, 170, 255, 0.15)',
    },
    macd: {
      dif: 'rgba(90, 140, 255, 1)',
      dea: 'rgba(255, 170, 50, 1)',
      // MACD 柱与蜡烛遵循同一涨跌约定（base=Western：多头=绿、空头=红），
      // 这样 withAsiaMarketColors 交换后即为亚洲市场「红涨绿跌」。
      barUp: '#4ecdc4',
      barUpLight: '#a8e6e1',
      barDown: '#ff6b6b',
      barDownLight: '#ffb3b3',
    },
    rsi: {
      rsi1: 'rgba(90, 140, 255, 1)',
      rsi2: 'rgba(255, 170, 50, 1)',
      rsi3: 'rgba(180, 70, 205, 1)',
      guide: 'rgba(255, 255, 255, 0.3)',
    },
    cci: {
      cci: 'rgba(90, 140, 255, 1)',
      overbought: 'rgba(255, 80, 100, 0.6)',
      oversold: 'rgba(60, 200, 160, 0.6)',
    },
    kdj: {
      k: 'rgba(90, 140, 255, 1)',
      d: 'rgba(255, 170, 50, 1)',
      j: 'rgba(180, 70, 205, 1)',
      guide: 'rgba(255, 255, 255, 0.3)',
    },
    mom: {
      mom: 'rgba(90, 140, 255, 1)',
      zero: 'rgba(255, 255, 255, 0.2)',
    },
    wmsr: {
      wmsr: 'rgba(90, 140, 255, 1)',
      overbought: 'rgba(255, 80, 100, 0.6)',
      oversold: 'rgba(60, 200, 160, 0.6)',
      guide: 'rgba(255, 255, 255, 0.3)',
    },
    kst: {
      kst: 'rgba(90, 140, 255, 1)',
      signal: 'rgba(255, 170, 50, 1)',
    },
    expma: {
      fast: 'rgba(255, 170, 50, 1)',
      slow: 'rgba(90, 140, 255, 1)',
    },
    ene: {
      upper: 'rgba(255, 80, 100, 1)',
      middle: 'rgba(90, 140, 255, 1)',
      lower: 'rgba(60, 200, 160, 1)',
    },
    ichimoku: {
      tenkan: 'rgb(224, 96, 86)',
      kijun: 'rgba(90, 140, 255, 1)',
      spanA: 'rgba(60, 200, 160, 1)',
      spanB: '#dc2626',
      chikou: 'rgba(180, 70, 205, 1)',
    },
    fib: {
      l618: '#f87171',
      l786: '#d97706',
    },
    gmma: {
      g8: '#f87171',
      g10: '#fb7185',
      g50: '#a78bfa',
      g60: '#818cf8',
    },
    pivot: {
      resistance: '#f87171',
    },
    label: {
      bg: 'rgba(30, 30, 40, 0.9)',
      text: '#ffffff',
    },
    lastPriceLabel: {
      bg: 'rgba(60, 50, 55, 0.98)',
    },
    referenceLine: {
      neutral: 'rgba(255, 255, 255, 0.3)',
    },
    wmsrGrid: 'rgba(255, 255, 255, 0.1)',
    ui: {
      background: darkInterfaceColors.background,
      surface: darkInterfaceColors.surface,
      surroundBackground: '#191A1E', // 图表周围的工作区背景：标题栏、工具栏、侧边栏与面板外壳。
      // 活动标签的填充：与标题栏同色，边界只由栏内 SVG 轮廓负责。
      tabActiveBackground: darkInterfaceColors.tabActiveBackground,
      noticeBackground: darkInterfaceColors.noticeBackground,
      inputBackground: darkInterfaceColors.inputBackground,
      card: darkInterfaceColors.card,
      input: darkInterfaceColors.input,
      popover: darkInterfaceColors.card,
      controlBackground: darkInterfaceColors.controlBackground,
      hover: darkInterfaceColors.hover,
      selected: darkInterfaceColors.selected,
      active: darkInterfaceColors.active,
      onActive: darkInterfaceColors.onActive,
      brandSurface: darkInterfaceColors.brandSurface,
      brandOn: darkInterfaceColors.brandOn,
      highlight: darkInterfaceColors.highlight,
      selection: darkInterfaceColors.selection,
      focusRing: darkInterfaceColors.focusRing,
      border: darkInterfaceColors.border,
      borderStrong: darkInterfaceColors.borderStrong,
      text: darkInterfaceColors.text,
      textSoft: darkInterfaceColors.textSoft,
      muted: darkInterfaceColors.muted,
      accent: darkInterfaceColors.accent,
      accentStrong: darkInterfaceColors.accentStrong,
      focus: darkInterfaceColors.focus,
      warningBackground: darkInterfaceColors.warningBackground,
      warningBorder: darkInterfaceColors.warningBorder,
      warningText: darkInterfaceColors.warningText,
      warningStrong: darkInterfaceColors.warningStrong,
      dangerBackground: darkInterfaceColors.dangerBackground,
      dangerBorder: darkInterfaceColors.dangerBorder,
      dangerText: darkInterfaceColors.dangerText,
      success: darkInterfaceColors.success,
      warning: darkInterfaceColors.warning,
      danger: darkInterfaceColors.danger,
      neutral: darkInterfaceColors.neutral,
      onAccent: darkInterfaceColors.onAccent,
      secondaryButtonText: darkInterfaceColors.secondaryButtonText,
      switchOn: darkInterfaceColors.switchOn,
      switchOff: darkInterfaceColors.switchOff,
      switchThumb: darkInterfaceColors.switchThumb,
    },
    agent: {
      composerControlBackground: darkInterfaceColors.controlBackground,
      composerControlHover: darkInterfaceColors.hover,
      userMessage: darkInterfaceColors.controlBackground,
      backdrop: 'rgba(0, 0, 0, 0.35)',
      panelShadow: 'rgba(0, 0, 0, 0.2)',
    },
  },
}
