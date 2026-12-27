/**
 * 底部菜单图标：24×24 网格的 KCQ Hairline Precision 图标集。
 *
 * 与桌面图标共用同一套线宽、双色景深与动效锚点约定，但采用独立的底部菜单构图：
 * 指标框内曲线、绘图笔尖、更多三点与设置滑杆，保证底部栏在无文字提示时仍可识别。
 */
import type { KlcIconSpec } from '../types.js'
import { c, g, l, p } from './builders.js'

const dock24 = (id: string, label: string, nodes: KlcIconSpec['nodes']): KlcIconSpec => ({
  id,
  label,
  category: 'navigation',
  grid: 24,
  nodes,
})

export const KLC_DOCK_ICON_SPECS: readonly KlcIconSpec[] = [
  dock24('dock-indicators', '底部菜单-指标', [
    p(
      'M6.5 4.5H17.5A2.5 2.5 0 0 1 20 7V17A2.5 2.5 0 0 1 17.5 19.5' +
        'H6.5A2.5 2.5 0 0 1 4 17V7A2.5 2.5 0 0 1 6.5 4.5Z',
      { strokeTone: 'cyan', op: 0.5 },
    ),
    p('M7.2 15.2L10.5 11.2L13.5 13.5L17 8.8', {
      strokeTone: 'blue',
      join: 'round',
      fx: 'draw',
    }),
    c(17, 8.8, 1.45, { fillSolid: true, fillTone: 'blue' }),
  ]),
  dock24('dock-drawings', '底部菜单-绘图', [
    g(
      'write',
      [
        p('M5 18.8L6.2 14.3L15.3 5.2A2.1 2.1 0 0 1 18.8 8.7L9.7 17.8L5 18.8Z', {
          strokeTone: 'blue',
          join: 'round',
        }),
        p('M13.4 7.1L16.9 10.6', { strokeTone: 'cyan', join: 'round' }),
        l(5.2, 18.6, 9.7, 17.8, { w: 1.2, op: 0.72, strokeTone: 'cyan' }),
      ],
      { ox: 12, oy: 12 },
    ),
  ]),
  dock24('dock-more', '底部菜单-更多', [
    c(5.5, 12, 1.45, { fillSolid: true, fillTone: 'blue' }),
    c(12, 12, 1.45, { fillSolid: true, fillTone: 'cyan' }),
    c(18.5, 12, 1.45, { fillSolid: true, fillTone: 'blue' }),
  ]),
  dock24('dock-settings', '底部菜单-设置', [
    c(12, 12, 4.8, { wash: true, fillTone: 'blue', strokeTone: 'blue' }),
    c(12, 12, 1.9, { strokeTone: 'cyan' }),
    p(
      'M12 3V5.2M12 18.8V21M3 12H5.2M18.8 12H21' +
        'M5.6 5.6L7.2 7.2M16.8 16.8L18.4 18.4M18.4 5.6L16.8 7.2M7.2 16.8L5.6 18.4',
      { strokeTone: 'cyan', join: 'round' },
    ),
  ]),
]
