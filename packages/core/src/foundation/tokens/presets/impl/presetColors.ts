// 生成文件：由 `pnpm tokens:build` 从 src/foundation/tokens/dtcg/preset/*.tokens.json 生成，请勿手改。
import { darkInterfaceColors, lightInterfaceColors } from '../../interface-colors.js'
import type { ColorTokens } from '../../types.js'

export const exchangeColors = {
  light: {
    background: '#FAFAFA',
    foreground: lightInterfaceColors.text,
    chartBackground: '#FAFAFA',
    legendBackground: '#FAFAFACC', // = visual.background at alpha 0xCC.
    floatingSurface: '#FFFFFF',
    chartNavigationBackground: lightInterfaceColors.surface,
    candleUpBody: '#089981',
    candleUpBorder: '#089981',
    candleUpWick: '#089981',
    candleDownBody: '#f23645',
    candleDownBorder: '#f23645',
    candleDownWick: '#f23645',
    candleDojiBorder: '#6E6E6E',
    performancePositive: '#0B7A50',
    performanceNegative: '#C2363B',
    performanceNeutral: '#5A5A5A',
    volumeUp: '#0F8B5C66', // 40% alpha — paired with candleUp
    volumeDown: '#C2363B66',
    volumeNeutral: '#00000066',
    axisText: '#666666',
    axisLine: '#D9D9D9',
    axisTick: '#D9D9D9',
    gridMajor: '#E6E6E6',
    gridMinor: '#F0F0F0',
    tradingDaySeparator: '#2563EB',
    crosshairLine: '#666666',
    crosshairLabelBg: '#262626',
    crosshairLabelText: '#FAFAFA',
    selectionFill: '#17171726', // = visual.accent at alpha 0x26.
    selectionStroke: '#171717',
    tooltipBg: '#FFFFFF',
    tooltipText: '#262626',
    tooltipBorder: '#8C8C8C',
    heatmapColdest: '#F0F4F8',
    heatmapHottest: '#1F3A5F',
    // 足迹图专用红/灰配色：Bid 红、Ask 中性灰，不随涨跌约定翻转。
    footprintCell: {
      bid: '#d64b4b',
      ask: '#929292',
      text: '#303030',
    },
    // 成交量分布：价值区外用中性半透明，价值区内分上涨/下跌两色；POC 使用中性低饱和参考线，不占用涨跌/告警语义，VAH/VAL 为价值区边界。
    volumeProfile: {
      up: '#0000001A',
      down: '#00000033',
      valueAreaUp: '#2D7FF9B3',
      valueAreaDown: '#D9A600B3',
      valueAreaBand: '#2D7FF91C',
      pointOfControl: '#434B5AD9',
      valueAreaHigh: '#2D7FF999',
      valueAreaLow: '#2D7FF999',
      boxBackground: '#00000008',
    },
    alertActive: '#2D7FF9',
    // alertTriggered: orange #F97316 was 2.69:1 on white (fails AA
    // non-text). Darkened to #C2410C → 4.13:1.
    alertTriggered: '#C2410C',
    alertMuted: '#9CA3AF',
    avwapLine: '#7C3AED',
    avwapBand: '#7C3AED33',
    // mtfOverlay: sky #0EA5E9 was 2.66:1 on white. Darkened to
    // #0369A1 → 4.59:1.
    mtfOverlay: '#0369A1',
    timeSharePriceLine: '#4A90D9',
    timeShareAvgLine: '#F5A623',
    timeShareAreaUp: 'rgba(15, 139, 92, 0.15)',
    timeShareAreaDown: 'rgba(213, 19, 26, 0.15)',
    timeSharePreClose: '#888888',
    timeShareVolume: '#4A90D9',
    palette: {
      // Okabe-Ito-derived qualitative scale, AA on #FAFAFA
      // strong blue
      i1: '#0072B2',
      i2: '#E69F00', // amber
      i3: '#009E73', // teal-green
      i4: '#CC79A7', // pink
      i5: '#D55E00', // burnt orange
      i6: '#56B4E9', // sky
      i7: '#F0E442', // yellow (use sparingly — low contrast)
      i8: '#7C3AED', // purple
      i9: '#2D7FF9', // blue
      i10: '#6E6E6E', // neutral gray
      indicatorAtr: '#d97706',
    },
    // 脚本 Color 枚举别名的主题取值。17 个独立色值按浅色画布单独调亮度，与 chartBackground 的非文字对比度均不低于 3:1；foreground 直接复用画布前景 Token，脚本侧只写别名，具体色值由宿主解析。
    scriptPalette: {
      red: '#DF453B', // 红
      deepOrange: '#D05711', // 深橙
      orange: '#BA680A', // 橙
      amber: '#9D7704', // 琥珀
      yellow: '#8D7D07', // 黄
      lime: '#6C8621', // 青柠
      lightGreen: '#588934', // 浅绿
      green: '#298E43', // 绿
      teal: '#148B7E', // 蓝绿
      cyan: '#168999', // 青
      lightBlue: '#0F84BF', // 浅蓝
      blue: '#177AEC', // 蓝
      indigo: '#6574D9', // 靛蓝
      purple: '#A85BCF', // 紫
      pink: '#E23680', // 粉
      brown: '#A17257', // 棕
      blueGray: '#668093', // 蓝灰
      gray: '#7C7C7C', // 灰
    },
    ui: {
      background: '#FAFAFA',
      surface: '#FFFFFF',
      surroundBackground: lightInterfaceColors.surroundBackground, // 图表周围的工作区背景：标题栏、工具栏、侧边栏与面板外壳。
      tabActiveBackground: '#F1F3F7',
      noticeBackground: lightInterfaceColors.noticeBackground,
      inputBackground: lightInterfaceColors.inputBackground,
      card: '#F5F5F5',
      input: '#EFEFEF',
      popover: lightInterfaceColors.popover,
      controlBackground: '#EFEFEF',
      hover: '#E7E7E7',
      selected: '#EBEBEB',
      active: lightInterfaceColors.active,
      onActive: lightInterfaceColors.onActive,
      brandSurface: lightInterfaceColors.brandSurface,
      brandOn: lightInterfaceColors.brandOn,
      highlight: lightInterfaceColors.highlight,
      selection: lightInterfaceColors.selection,
      focusRing: lightInterfaceColors.focusRing,
      border: '#D9D9D9',
      borderStrong: '#8C8C8C',
      text: lightInterfaceColors.text,
      textSoft: lightInterfaceColors.textSoft,
      muted: lightInterfaceColors.muted,
      accent: '#171717',
      accentStrong: '#171717',
      focus: '#171717',
      warningBackground: lightInterfaceColors.warningBackground,
      warningBorder: lightInterfaceColors.warningBorder,
      warningText: lightInterfaceColors.warningText,
      warningStrong: lightInterfaceColors.warningStrong,
      dangerBackground: lightInterfaceColors.dangerBackground,
      dangerBorder: lightInterfaceColors.dangerBorder,
      dangerText: lightInterfaceColors.dangerText,
      success: lightInterfaceColors.success,
      warning: lightInterfaceColors.warning,
      danger: lightInterfaceColors.danger,
      neutral: lightInterfaceColors.neutral,
      onAccent: '#FFFFFF',
      secondaryButtonText: lightInterfaceColors.secondaryButtonText,
      switchOn: lightInterfaceColors.switchOn,
      switchOff: lightInterfaceColors.switchOff,
      switchThumb: lightInterfaceColors.switchThumb,
    },
    agent: {
      composerControlBackground: lightInterfaceColors.controlBackground,
      composerControlHover: lightInterfaceColors.hover,
      userMessage: '#F5F5F5',
      backdrop: 'rgba(0, 0, 0, 0.35)',
      panelShadow: 'rgba(0, 0, 0, 0.2)',
    },
  },
  dark: {
    background: '#0B0E11',
    foreground: darkInterfaceColors.text,
    chartBackground: '#0B0E11',
    legendBackground: '#0B0E11CC', // = visual.background at alpha 0xCC.
    floatingSurface: '#12161C',
    chartNavigationBackground: '#1E2329',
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
    axisText: '#A7B0BD',
    axisLine: '#30363F',
    axisTick: '#30363F',
    gridMajor: '#20262F',
    gridMinor: '#171D24',
    tradingDaySeparator: '#4A9EFF',
    crosshairLine: '#A7B0BD',
    crosshairLabelBg: '#1E2329',
    crosshairLabelText: '#EAECEF',
    selectionFill: '#F0B90B26', // = visual.accent at alpha 0x26.
    selectionStroke: '#F0B90B',
    tooltipBg: '#12161C',
    tooltipText: '#EAECEF',
    tooltipBorder: '#596372',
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
    // 脚本 Color 枚举别名的主题取值。17 个独立色值按深色画布单独调亮度，与 chartBackground 的非文字对比度均不低于 3:1；foreground 直接复用画布前景 Token，脚本侧只写别名，具体色值由宿主解析。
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
    },
    ui: {
      background: '#0B0E11',
      surface: '#12161C',
      surroundBackground: '#12161C', // 图表周围的工作区背景：标题栏、工具栏、侧边栏与面板外壳。
      tabActiveBackground: '#12161C',
      noticeBackground: '#1E2329',
      inputBackground: '#1E2329',
      card: '#181D24',
      input: '#1E2329',
      popover: '#181D24',
      controlBackground: '#1E2329',
      hover: '#252B32',
      selected: '#22272E',
      active: darkInterfaceColors.active,
      onActive: darkInterfaceColors.onActive,
      brandSurface: darkInterfaceColors.brandSurface,
      brandOn: darkInterfaceColors.brandOn,
      highlight: darkInterfaceColors.highlight,
      selection: darkInterfaceColors.selection,
      focusRing: darkInterfaceColors.focusRing,
      border: '#30363F',
      borderStrong: '#596372',
      text: darkInterfaceColors.text,
      textSoft: darkInterfaceColors.textSoft,
      muted: darkInterfaceColors.muted,
      accent: '#F0B90B',
      accentStrong: '#F0B90B',
      focus: '#F0B90B',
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
      onAccent: '#171A1F',
      secondaryButtonText: darkInterfaceColors.secondaryButtonText,
      switchOn: darkInterfaceColors.switchOn,
      switchOff: darkInterfaceColors.switchOff,
      switchThumb: darkInterfaceColors.switchThumb,
    },
    agent: {
      composerControlBackground: '#1E2329',
      composerControlHover: '#252B32',
      userMessage: '#181D24',
      backdrop: 'rgba(0, 0, 0, 0.35)',
      panelShadow: 'rgba(0, 0, 0, 0.2)',
    },
  },
} satisfies Record<'light' | 'dark', ColorTokens>

export const terminalColors = {
  light: {
    background: '#F0F2F5',
    foreground: lightInterfaceColors.text,
    chartBackground: '#F0F2F5',
    legendBackground: '#F0F2F5CC', // = visual.background at alpha 0xCC.
    floatingSurface: '#FFFFFF',
    chartNavigationBackground: lightInterfaceColors.surface,
    candleUpBody: '#089981',
    candleUpBorder: '#089981',
    candleUpWick: '#089981',
    candleDownBody: '#f23645',
    candleDownBorder: '#f23645',
    candleDownWick: '#f23645',
    candleDojiBorder: '#6E6E6E',
    performancePositive: '#0B7A50',
    performanceNegative: '#C2363B',
    performanceNeutral: '#5A5A5A',
    volumeUp: '#0F8B5C66', // 40% alpha — paired with candleUp
    volumeDown: '#C2363B66',
    volumeNeutral: '#00000066',
    axisText: '#526176',
    axisLine: '#ACB8C8',
    axisTick: '#ACB8C8',
    gridMajor: '#CFD7E2',
    gridMinor: '#E2E7EE',
    tradingDaySeparator: '#2563EB',
    crosshairLine: '#526176',
    crosshairLabelBg: '#202A38',
    crosshairLabelText: '#F0F2F5',
    selectionFill: '#0072B233', // = color.palette.i1 at alpha 0x33.
    selectionStroke: '#0072B2', // 选区改用分类色，避免与高对比边界色混淆。
    tooltipBg: '#FFFFFF',
    tooltipText: '#202A38',
    tooltipBorder: '#78889D',
    heatmapColdest: '#F0F4F8',
    heatmapHottest: '#1F3A5F',
    // 足迹图专用红/灰配色：Bid 红、Ask 中性灰，不随涨跌约定翻转。
    footprintCell: {
      bid: '#d64b4b',
      ask: '#929292',
      text: '#303030',
    },
    // 成交量分布：价值区外用中性半透明，价值区内分上涨/下跌两色；POC 使用中性低饱和参考线，不占用涨跌/告警语义，VAH/VAL 为价值区边界。
    volumeProfile: {
      up: '#0000001A',
      down: '#00000033',
      valueAreaUp: '#2D7FF9B3',
      valueAreaDown: '#D9A600B3',
      valueAreaBand: '#2D7FF91C',
      pointOfControl: '#434B5AD9',
      valueAreaHigh: '#2D7FF999',
      valueAreaLow: '#2D7FF999',
      boxBackground: '#00000008',
    },
    alertActive: '#2D7FF9',
    // alertTriggered: orange #F97316 was 2.69:1 on white (fails AA
    // non-text). Darkened to #C2410C → 4.13:1.
    alertTriggered: '#C2410C',
    alertMuted: '#9CA3AF',
    avwapLine: '#7C3AED',
    avwapBand: '#7C3AED33',
    // mtfOverlay: sky #0EA5E9 was 2.66:1 on white. Darkened to
    // #0369A1 → 4.59:1.
    mtfOverlay: '#0369A1',
    timeSharePriceLine: '#4A90D9',
    timeShareAvgLine: '#F5A623',
    timeShareAreaUp: 'rgba(15, 139, 92, 0.15)',
    timeShareAreaDown: 'rgba(213, 19, 26, 0.15)',
    timeSharePreClose: '#888888',
    timeShareVolume: '#4A90D9',
    palette: {
      // Okabe-Ito-derived qualitative scale, AA on #FAFAFA
      // strong blue
      i1: '#0072B2',
      i2: '#E69F00', // amber
      i3: '#009E73', // teal-green
      i4: '#CC79A7', // pink
      i5: '#D55E00', // burnt orange
      i6: '#56B4E9', // sky
      i7: '#F0E442', // yellow (use sparingly — low contrast)
      i8: '#7C3AED', // purple
      i9: '#2D7FF9', // blue
      i10: '#6E6E6E', // neutral gray
      indicatorAtr: '#d97706',
    },
    // 脚本 Color 枚举别名的主题取值。17 个独立色值按浅色画布单独调亮度，与 chartBackground 的非文字对比度均不低于 3:1；foreground 直接复用画布前景 Token，脚本侧只写别名，具体色值由宿主解析。
    scriptPalette: {
      red: '#DF453B', // 红
      deepOrange: '#D05711', // 深橙
      orange: '#BA680A', // 橙
      amber: '#9D7704', // 琥珀
      yellow: '#8D7D07', // 黄
      lime: '#6C8621', // 青柠
      lightGreen: '#588934', // 浅绿
      green: '#298E43', // 绿
      teal: '#148B7E', // 蓝绿
      cyan: '#168999', // 青
      lightBlue: '#0F84BF', // 浅蓝
      blue: '#177AEC', // 蓝
      indigo: '#6574D9', // 靛蓝
      purple: '#A85BCF', // 紫
      pink: '#E23680', // 粉
      brown: '#A17257', // 棕
      blueGray: '#668093', // 蓝灰
      gray: '#7C7C7C', // 灰
    },
    ui: {
      background: '#F0F2F5',
      surface: '#FFFFFF',
      surroundBackground: lightInterfaceColors.surroundBackground, // 图表周围的工作区背景：标题栏、工具栏、侧边栏与面板外壳。
      tabActiveBackground: '#F1F3F7',
      noticeBackground: lightInterfaceColors.noticeBackground,
      inputBackground: lightInterfaceColors.inputBackground,
      card: '#E8ECF1',
      input: '#E2E7EE',
      popover: lightInterfaceColors.popover,
      controlBackground: '#E2E7EE',
      hover: '#D6DEE8',
      selected: '#DBE2EB',
      active: lightInterfaceColors.active,
      onActive: lightInterfaceColors.onActive,
      brandSurface: lightInterfaceColors.brandSurface,
      brandOn: lightInterfaceColors.brandOn,
      highlight: lightInterfaceColors.highlight,
      selection: lightInterfaceColors.selection,
      focusRing: lightInterfaceColors.focusRing,
      border: '#ACB8C8',
      borderStrong: '#78889D',
      text: lightInterfaceColors.text,
      textSoft: lightInterfaceColors.textSoft,
      muted: lightInterfaceColors.muted,
      accent: '#9E4A08',
      accentStrong: '#9E4A08',
      focus: '#9E4A08',
      warningBackground: lightInterfaceColors.warningBackground,
      warningBorder: lightInterfaceColors.warningBorder,
      warningText: lightInterfaceColors.warningText,
      warningStrong: lightInterfaceColors.warningStrong,
      dangerBackground: lightInterfaceColors.dangerBackground,
      dangerBorder: lightInterfaceColors.dangerBorder,
      dangerText: lightInterfaceColors.dangerText,
      success: lightInterfaceColors.success,
      warning: lightInterfaceColors.warning,
      danger: lightInterfaceColors.danger,
      neutral: lightInterfaceColors.neutral,
      onAccent: '#FFFFFF',
      secondaryButtonText: lightInterfaceColors.secondaryButtonText,
      switchOn: lightInterfaceColors.switchOn,
      switchOff: lightInterfaceColors.switchOff,
      switchThumb: lightInterfaceColors.switchThumb,
    },
    agent: {
      composerControlBackground: lightInterfaceColors.controlBackground,
      composerControlHover: lightInterfaceColors.hover,
      userMessage: '#E8ECF1',
      backdrop: 'rgba(0, 0, 0, 0.35)',
      panelShadow: 'rgba(0, 0, 0, 0.2)',
    },
  },
  dark: {
    background: '#101215',
    foreground: darkInterfaceColors.text,
    chartBackground: '#101215',
    legendBackground: '#101215CC', // = visual.background at alpha 0xCC.
    floatingSurface: '#191C21',
    chartNavigationBackground: '#242A32',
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
    axisText: '#B0BAC8',
    axisLine: '#454E5D',
    axisTick: '#454E5D',
    gridMajor: '#2C3440',
    gridMinor: '#202732',
    tradingDaySeparator: '#4A9EFF',
    crosshairLine: '#B0BAC8',
    crosshairLabelBg: '#242A32',
    crosshairLabelText: '#ECEFF4',
    selectionFill: '#4A9EFF33', // = color.palette.i1 at alpha 0x33.
    selectionStroke: '#4A9EFF', // 选区改用分类色，避免与高对比边界色混淆。
    tooltipBg: '#191C21',
    tooltipText: '#ECEFF4',
    tooltipBorder: '#69788D',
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
    // 脚本 Color 枚举别名的主题取值。17 个独立色值按深色画布单独调亮度，与 chartBackground 的非文字对比度均不低于 3:1；foreground 直接复用画布前景 Token，脚本侧只写别名，具体色值由宿主解析。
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
    },
    ui: {
      background: '#101215',
      surface: '#191C21',
      surroundBackground: '#191C21', // 图表周围的工作区背景：标题栏、工具栏、侧边栏与面板外壳。
      tabActiveBackground: '#191C21',
      noticeBackground: '#242A32',
      inputBackground: '#242A32',
      card: '#20242B',
      input: '#242A32',
      popover: '#20242B',
      controlBackground: '#242A32',
      hover: '#303843',
      selected: '#2B323B',
      active: darkInterfaceColors.active,
      onActive: darkInterfaceColors.onActive,
      brandSurface: darkInterfaceColors.brandSurface,
      brandOn: darkInterfaceColors.brandOn,
      highlight: darkInterfaceColors.highlight,
      selection: darkInterfaceColors.selection,
      focusRing: darkInterfaceColors.focusRing,
      border: '#454E5D',
      borderStrong: '#69788D',
      text: darkInterfaceColors.text,
      textSoft: darkInterfaceColors.textSoft,
      muted: darkInterfaceColors.muted,
      accent: '#FFAB45',
      accentStrong: '#FFAB45',
      focus: '#FFAB45',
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
      onAccent: '#16191E',
      secondaryButtonText: darkInterfaceColors.secondaryButtonText,
      switchOn: darkInterfaceColors.switchOn,
      switchOff: darkInterfaceColors.switchOff,
      switchThumb: darkInterfaceColors.switchThumb,
    },
    agent: {
      composerControlBackground: '#242A32',
      composerControlHover: '#303843',
      userMessage: '#20242B',
      backdrop: 'rgba(0, 0, 0, 0.35)',
      panelShadow: 'rgba(0, 0, 0, 0.2)',
    },
  },
} satisfies Record<'light' | 'dark', ColorTokens>

export const zenColors = {
  light: {
    background: '#F8F9F5',
    foreground: lightInterfaceColors.text,
    chartBackground: '#F8F9F5',
    legendBackground: '#F8F9F5CC', // = visual.background at alpha 0xCC.
    floatingSurface: '#FDFEFA',
    chartNavigationBackground: lightInterfaceColors.surface,
    candleUpBody: '#089981',
    candleUpBorder: '#089981',
    candleUpWick: '#089981',
    candleDownBody: '#f23645',
    candleDownBorder: '#f23645',
    candleDownWick: '#f23645',
    candleDojiBorder: '#6E6E6E',
    performancePositive: '#0B7A50',
    performanceNegative: '#C2363B',
    performanceNeutral: '#5A5A5A',
    volumeUp: '#0F8B5C66', // 40% alpha — paired with candleUp
    volumeDown: '#C2363B66',
    volumeNeutral: '#00000066',
    axisText: '#667760',
    axisLine: '#E3E8DB',
    axisTick: '#E3E8DB',
    gridMajor: '#EFF1E8',
    gridMinor: '#F4F6F0',
    tradingDaySeparator: '#2563EB',
    crosshairLine: '#667760',
    crosshairLabelBg: '#2D3A2F',
    crosshairLabelText: '#F8F9F5',
    selectionFill: '#49713F26', // = visual.accent at alpha 0x26.
    selectionStroke: '#49713F',
    tooltipBg: '#FDFEFA',
    tooltipText: '#2D3A2F',
    tooltipBorder: '#AAB99F',
    heatmapColdest: '#F0F4F8',
    heatmapHottest: '#1F3A5F',
    // 足迹图专用红/灰配色：Bid 红、Ask 中性灰，不随涨跌约定翻转。
    footprintCell: {
      bid: '#d64b4b',
      ask: '#929292',
      text: '#303030',
    },
    // 成交量分布：价值区外用中性半透明，价值区内分上涨/下跌两色；POC 使用中性低饱和参考线，不占用涨跌/告警语义，VAH/VAL 为价值区边界。
    volumeProfile: {
      up: '#0000001A',
      down: '#00000033',
      valueAreaUp: '#2D7FF9B3',
      valueAreaDown: '#D9A600B3',
      valueAreaBand: '#2D7FF91C',
      pointOfControl: '#434B5AD9',
      valueAreaHigh: '#2D7FF999',
      valueAreaLow: '#2D7FF999',
      boxBackground: '#00000008',
    },
    alertActive: '#2D7FF9',
    // alertTriggered: orange #F97316 was 2.69:1 on white (fails AA
    // non-text). Darkened to #C2410C → 4.13:1.
    alertTriggered: '#C2410C',
    alertMuted: '#9CA3AF',
    avwapLine: '#7C3AED',
    avwapBand: '#7C3AED33',
    // mtfOverlay: sky #0EA5E9 was 2.66:1 on white. Darkened to
    // #0369A1 → 4.59:1.
    mtfOverlay: '#0369A1',
    timeSharePriceLine: '#4A90D9',
    timeShareAvgLine: '#F5A623',
    timeShareAreaUp: 'rgba(15, 139, 92, 0.15)',
    timeShareAreaDown: 'rgba(213, 19, 26, 0.15)',
    timeSharePreClose: '#888888',
    timeShareVolume: '#4A90D9',
    palette: {
      // Okabe-Ito-derived qualitative scale, AA on #FAFAFA
      // strong blue
      i1: '#0072B2',
      i2: '#E69F00', // amber
      i3: '#009E73', // teal-green
      i4: '#CC79A7', // pink
      i5: '#D55E00', // burnt orange
      i6: '#56B4E9', // sky
      i7: '#F0E442', // yellow (use sparingly — low contrast)
      i8: '#7C3AED', // purple
      i9: '#2D7FF9', // blue
      i10: '#6E6E6E', // neutral gray
      indicatorAtr: '#d97706',
    },
    // 脚本 Color 枚举别名的主题取值。17 个独立色值按浅色画布单独调亮度，与 chartBackground 的非文字对比度均不低于 3:1；foreground 直接复用画布前景 Token，脚本侧只写别名，具体色值由宿主解析。
    scriptPalette: {
      red: '#DF453B', // 红
      deepOrange: '#D05711', // 深橙
      orange: '#BA680A', // 橙
      amber: '#9D7704', // 琥珀
      yellow: '#8D7D07', // 黄
      lime: '#6C8621', // 青柠
      lightGreen: '#588934', // 浅绿
      green: '#298E43', // 绿
      teal: '#148B7E', // 蓝绿
      cyan: '#168999', // 青
      lightBlue: '#0F84BF', // 浅蓝
      blue: '#177AEC', // 蓝
      indigo: '#6574D9', // 靛蓝
      purple: '#A85BCF', // 紫
      pink: '#E23680', // 粉
      brown: '#A17257', // 棕
      blueGray: '#668093', // 蓝灰
      gray: '#7C7C7C', // 灰
    },
    ui: {
      background: '#F8F9F5',
      surface: '#FDFEFA',
      surroundBackground: lightInterfaceColors.surroundBackground, // 图表周围的工作区背景：标题栏、工具栏、侧边栏与面板外壳。
      tabActiveBackground: '#F1F3F7',
      noticeBackground: lightInterfaceColors.noticeBackground,
      inputBackground: lightInterfaceColors.inputBackground,
      card: '#F3F5ED',
      input: '#EFF2E8',
      popover: lightInterfaceColors.popover,
      controlBackground: '#EFF2E8',
      hover: '#E7ECDF',
      selected: '#EBEFE3',
      active: lightInterfaceColors.active,
      onActive: lightInterfaceColors.onActive,
      brandSurface: lightInterfaceColors.brandSurface,
      brandOn: lightInterfaceColors.brandOn,
      highlight: lightInterfaceColors.highlight,
      selection: lightInterfaceColors.selection,
      focusRing: lightInterfaceColors.focusRing,
      border: '#E3E8DB',
      borderStrong: '#AAB99F',
      text: lightInterfaceColors.text,
      textSoft: lightInterfaceColors.textSoft,
      muted: lightInterfaceColors.muted,
      accent: '#49713F',
      accentStrong: '#49713F',
      focus: '#49713F',
      warningBackground: lightInterfaceColors.warningBackground,
      warningBorder: lightInterfaceColors.warningBorder,
      warningText: lightInterfaceColors.warningText,
      warningStrong: lightInterfaceColors.warningStrong,
      dangerBackground: lightInterfaceColors.dangerBackground,
      dangerBorder: lightInterfaceColors.dangerBorder,
      dangerText: lightInterfaceColors.dangerText,
      success: lightInterfaceColors.success,
      warning: lightInterfaceColors.warning,
      danger: lightInterfaceColors.danger,
      neutral: lightInterfaceColors.neutral,
      onAccent: '#FFFFFF',
      secondaryButtonText: lightInterfaceColors.secondaryButtonText,
      switchOn: lightInterfaceColors.switchOn,
      switchOff: lightInterfaceColors.switchOff,
      switchThumb: lightInterfaceColors.switchThumb,
    },
    agent: {
      composerControlBackground: lightInterfaceColors.controlBackground,
      composerControlHover: lightInterfaceColors.hover,
      userMessage: '#F3F5ED',
      backdrop: 'rgba(0, 0, 0, 0.35)',
      panelShadow: 'rgba(0, 0, 0, 0.2)',
    },
  },
  dark: {
    background: '#17201E',
    foreground: darkInterfaceColors.text,
    chartBackground: '#17201E',
    legendBackground: '#17201ECC', // = visual.background at alpha 0xCC.
    floatingSurface: '#1D2925',
    chartNavigationBackground: '#293A32',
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
    axisText: '#A9BDAF',
    axisLine: '#304039',
    axisTick: '#304039',
    gridMajor: '#1F2A25',
    gridMinor: '#1B2521',
    tradingDaySeparator: '#4A9EFF',
    crosshairLine: '#A9BDAF',
    crosshairLabelBg: '#293A32',
    crosshairLabelText: '#E2ECE5',
    selectionFill: '#A3C9AB26', // = visual.accent at alpha 0x26.
    selectionStroke: '#A3C9AB',
    tooltipBg: '#1D2925',
    tooltipText: '#E2ECE5',
    tooltipBorder: '#597466',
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
    // 脚本 Color 枚举别名的主题取值。17 个独立色值按深色画布单独调亮度，与 chartBackground 的非文字对比度均不低于 3:1；foreground 直接复用画布前景 Token，脚本侧只写别名，具体色值由宿主解析。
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
    },
    ui: {
      background: '#17201E',
      surface: '#1D2925',
      surroundBackground: '#1D2925', // 图表周围的工作区背景：标题栏、工具栏、侧边栏与面板外壳。
      tabActiveBackground: '#1D2925',
      noticeBackground: '#293A32',
      inputBackground: '#293A32',
      card: '#23312C',
      input: '#293A32',
      popover: '#23312C',
      controlBackground: '#293A32',
      hover: '#30443A',
      selected: '#2D4036',
      active: darkInterfaceColors.active,
      onActive: darkInterfaceColors.onActive,
      brandSurface: darkInterfaceColors.brandSurface,
      brandOn: darkInterfaceColors.brandOn,
      highlight: darkInterfaceColors.highlight,
      selection: darkInterfaceColors.selection,
      focusRing: darkInterfaceColors.focusRing,
      border: '#304039',
      borderStrong: '#597466',
      text: darkInterfaceColors.text,
      textSoft: darkInterfaceColors.textSoft,
      muted: darkInterfaceColors.muted,
      accent: '#A3C9AB',
      accentStrong: '#A3C9AB',
      focus: '#A3C9AB',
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
      onAccent: '#18271D',
      secondaryButtonText: darkInterfaceColors.secondaryButtonText,
      switchOn: darkInterfaceColors.switchOn,
      switchOff: darkInterfaceColors.switchOff,
      switchThumb: darkInterfaceColors.switchThumb,
    },
    agent: {
      composerControlBackground: '#293A32',
      composerControlHover: '#30443A',
      userMessage: '#23312C',
      backdrop: 'rgba(0, 0, 0, 0.35)',
      panelShadow: 'rgba(0, 0, 0, 0.2)',
    },
  },
} satisfies Record<'light' | 'dark', ColorTokens>

export const quantColors = {
  light: {
    background: '#F7F8FC',
    foreground: lightInterfaceColors.text,
    chartBackground: '#F7F8FC',
    legendBackground: '#F7F8FCCC', // = visual.background at alpha 0xCC.
    floatingSurface: '#FFFFFF',
    chartNavigationBackground: lightInterfaceColors.surface,
    candleUpBody: '#089981',
    candleUpBorder: '#089981',
    candleUpWick: '#089981',
    candleDownBody: '#f23645',
    candleDownBorder: '#f23645',
    candleDownWick: '#f23645',
    candleDojiBorder: '#6E6E6E',
    performancePositive: '#0B7A50',
    performanceNegative: '#C2363B',
    performanceNeutral: '#5A5A5A',
    volumeUp: '#0F8B5C66', // 40% alpha — paired with candleUp
    volumeDown: '#C2363B66',
    volumeNeutral: '#00000066',
    axisText: '#606F91',
    axisLine: '#D4DAEB',
    axisTick: '#D4DAEB',
    gridMajor: '#E2E7F3',
    gridMinor: '#EDF0F8',
    tradingDaySeparator: '#2563EB',
    crosshairLine: '#606F91',
    crosshairLabelBg: '#2B3150',
    crosshairLabelText: '#F7F8FC',
    selectionFill: '#5B4FBB26', // = visual.accent at alpha 0x26.
    selectionStroke: '#5B4FBB',
    tooltipBg: '#FFFFFF',
    tooltipText: '#2B3150',
    tooltipBorder: '#939FC2',
    heatmapColdest: '#F0F4F8',
    heatmapHottest: '#1F3A5F',
    // 足迹图专用红/灰配色：Bid 红、Ask 中性灰，不随涨跌约定翻转。
    footprintCell: {
      bid: '#d64b4b',
      ask: '#929292',
      text: '#303030',
    },
    // 成交量分布：价值区外用中性半透明，价值区内分上涨/下跌两色；POC 使用中性低饱和参考线，不占用涨跌/告警语义，VAH/VAL 为价值区边界。
    volumeProfile: {
      up: '#0000001A',
      down: '#00000033',
      valueAreaUp: '#2D7FF9B3',
      valueAreaDown: '#D9A600B3',
      valueAreaBand: '#2D7FF91C',
      pointOfControl: '#434B5AD9',
      valueAreaHigh: '#2D7FF999',
      valueAreaLow: '#2D7FF999',
      boxBackground: '#00000008',
    },
    alertActive: '#2D7FF9',
    // alertTriggered: orange #F97316 was 2.69:1 on white (fails AA
    // non-text). Darkened to #C2410C → 4.13:1.
    alertTriggered: '#C2410C',
    alertMuted: '#9CA3AF',
    avwapLine: '#7C3AED',
    avwapBand: '#7C3AED26', // = color.palette.i8 at alpha 0x26.
    mtfOverlay: '#56B4E9',
    timeSharePriceLine: '#4A90D9',
    timeShareAvgLine: '#F5A623',
    timeShareAreaUp: 'rgba(15, 139, 92, 0.15)',
    timeShareAreaDown: 'rgba(213, 19, 26, 0.15)',
    timeSharePreClose: '#888888',
    timeShareVolume: '#4A90D9',
    palette: {
      // Okabe-Ito-derived qualitative scale, AA on #FAFAFA
      // strong blue
      i1: '#0072B2',
      i2: '#E69F00', // amber
      i3: '#009E73', // teal-green
      i4: '#CC79A7', // pink
      i5: '#D55E00', // burnt orange
      i6: '#56B4E9', // sky
      i7: '#F0E442', // yellow (use sparingly — low contrast)
      i8: '#7C3AED', // purple
      i9: '#2D7FF9', // blue
      i10: '#6E6E6E', // neutral gray
      indicatorAtr: '#d97706',
    },
    // 脚本 Color 枚举别名的主题取值。17 个独立色值按浅色画布单独调亮度，与 chartBackground 的非文字对比度均不低于 3:1；foreground 直接复用画布前景 Token，脚本侧只写别名，具体色值由宿主解析。
    scriptPalette: {
      red: '#DF453B', // 红
      deepOrange: '#D05711', // 深橙
      orange: '#BA680A', // 橙
      amber: '#9D7704', // 琥珀
      yellow: '#8D7D07', // 黄
      lime: '#6C8621', // 青柠
      lightGreen: '#588934', // 浅绿
      green: '#298E43', // 绿
      teal: '#148B7E', // 蓝绿
      cyan: '#168999', // 青
      lightBlue: '#0F84BF', // 浅蓝
      blue: '#177AEC', // 蓝
      indigo: '#6574D9', // 靛蓝
      purple: '#A85BCF', // 紫
      pink: '#E23680', // 粉
      brown: '#A17257', // 棕
      blueGray: '#668093', // 蓝灰
      gray: '#7C7C7C', // 灰
    },
    ui: {
      background: '#F7F8FC',
      surface: '#FFFFFF',
      surroundBackground: lightInterfaceColors.surroundBackground, // 图表周围的工作区背景：标题栏、工具栏、侧边栏与面板外壳。
      tabActiveBackground: '#F1F3F7',
      noticeBackground: lightInterfaceColors.noticeBackground,
      inputBackground: lightInterfaceColors.inputBackground,
      card: '#F0F2FA',
      input: '#EAEFFA',
      popover: lightInterfaceColors.popover,
      controlBackground: '#EAEFFA',
      hover: '#E0E6F5',
      selected: '#E5EAF7',
      active: lightInterfaceColors.active,
      onActive: lightInterfaceColors.onActive,
      brandSurface: lightInterfaceColors.brandSurface,
      brandOn: lightInterfaceColors.brandOn,
      highlight: lightInterfaceColors.highlight,
      selection: lightInterfaceColors.selection,
      focusRing: lightInterfaceColors.focusRing,
      border: '#D4DAEB',
      borderStrong: '#939FC2',
      text: lightInterfaceColors.text,
      textSoft: lightInterfaceColors.textSoft,
      muted: lightInterfaceColors.muted,
      accent: '#5B4FBB',
      accentStrong: '#5B4FBB',
      focus: '#5B4FBB',
      warningBackground: lightInterfaceColors.warningBackground,
      warningBorder: lightInterfaceColors.warningBorder,
      warningText: lightInterfaceColors.warningText,
      warningStrong: lightInterfaceColors.warningStrong,
      dangerBackground: lightInterfaceColors.dangerBackground,
      dangerBorder: lightInterfaceColors.dangerBorder,
      dangerText: lightInterfaceColors.dangerText,
      success: lightInterfaceColors.success,
      warning: lightInterfaceColors.warning,
      danger: lightInterfaceColors.danger,
      neutral: lightInterfaceColors.neutral,
      onAccent: '#FFFFFF',
      secondaryButtonText: lightInterfaceColors.secondaryButtonText,
      switchOn: lightInterfaceColors.switchOn,
      switchOff: lightInterfaceColors.switchOff,
      switchThumb: lightInterfaceColors.switchThumb,
    },
    agent: {
      composerControlBackground: lightInterfaceColors.controlBackground,
      composerControlHover: lightInterfaceColors.hover,
      userMessage: '#F0F2FA',
      backdrop: 'rgba(0, 0, 0, 0.35)',
      panelShadow: 'rgba(0, 0, 0, 0.2)',
    },
  },
  dark: {
    background: '#141625',
    foreground: darkInterfaceColors.text,
    chartBackground: '#141625',
    legendBackground: '#141625CC', // = visual.background at alpha 0xCC.
    floatingSurface: '#1C2033',
    chartNavigationBackground: '#282F49',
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
    axisText: '#ACB8D2',
    axisLine: '#38415F',
    axisTick: '#38415F',
    gridMajor: '#262C43',
    gridMinor: '#1D2236',
    tradingDaySeparator: '#4A9EFF',
    crosshairLine: '#ACB8D2',
    crosshairLabelBg: '#282F49',
    crosshairLabelText: '#E1E7F5',
    selectionFill: '#A7A2FF26', // = visual.accent at alpha 0x26.
    selectionStroke: '#A7A2FF',
    tooltipBg: '#1C2033',
    tooltipText: '#E1E7F5',
    tooltipBorder: '#63709D',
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
    avwapBand: '#A78BFA26', // = color.palette.i8 at alpha 0x26.
    mtfOverlay: '#7DD3FC',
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
    // 脚本 Color 枚举别名的主题取值。17 个独立色值按深色画布单独调亮度，与 chartBackground 的非文字对比度均不低于 3:1；foreground 直接复用画布前景 Token，脚本侧只写别名，具体色值由宿主解析。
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
    },
    ui: {
      background: '#141625',
      surface: '#1C2033',
      surroundBackground: '#1C2033', // 图表周围的工作区背景：标题栏、工具栏、侧边栏与面板外壳。
      tabActiveBackground: '#1C2033',
      noticeBackground: '#282F49',
      inputBackground: '#282F49',
      card: '#232940',
      input: '#282F49',
      popover: '#232940',
      controlBackground: '#282F49',
      hover: '#313B58',
      selected: '#2D3651',
      active: darkInterfaceColors.active,
      onActive: darkInterfaceColors.onActive,
      brandSurface: darkInterfaceColors.brandSurface,
      brandOn: darkInterfaceColors.brandOn,
      highlight: darkInterfaceColors.highlight,
      selection: darkInterfaceColors.selection,
      focusRing: darkInterfaceColors.focusRing,
      border: '#38415F',
      borderStrong: '#63709D',
      text: darkInterfaceColors.text,
      textSoft: darkInterfaceColors.textSoft,
      muted: darkInterfaceColors.muted,
      accent: '#A7A2FF',
      accentStrong: '#A7A2FF',
      focus: '#A7A2FF',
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
      onAccent: '#19172F',
      secondaryButtonText: darkInterfaceColors.secondaryButtonText,
      switchOn: darkInterfaceColors.switchOn,
      switchOff: darkInterfaceColors.switchOff,
      switchThumb: darkInterfaceColors.switchThumb,
    },
    agent: {
      composerControlBackground: '#282F49',
      composerControlHover: '#313B58',
      userMessage: '#232940',
      backdrop: 'rgba(0, 0, 0, 0.35)',
      panelShadow: 'rgba(0, 0, 0, 0.2)',
    },
  },
} satisfies Record<'light' | 'dark', ColorTokens>
