/** 设置路由纯转换测试：覆盖详情、Navigator 与关闭态之间的完整返回表。 */
import { describe, expect, it } from 'vitest'
import {
  backSettingsRoute,
  closedSettingsRoute,
  detailSettingsRoute,
  navigatorSettingsRoute,
} from '../impl/settingsRoute.js'
import type { SettingsRoute } from '../types.js'

describe('settingsRoute', () => {
  it.each<readonly [string, SettingsRoute, SettingsRoute]>([
    ['detail -> navigator', detailSettingsRoute({ page: 'shortcuts' }), navigatorSettingsRoute()],
    ['navigator -> closed', navigatorSettingsRoute(), closedSettingsRoute()],
    ['closed -> closed', closedSettingsRoute(), closedSettingsRoute()],
  ])('back from %s reaches the next route', (_name, current, expected) => {
    expect(backSettingsRoute(current)).toEqual(expected)
  })

  it('keeps the requested page and item in a detail route', () => {
    expect(detailSettingsRoute({ page: 'main', item: 'showGridLines' })).toEqual({
      kind: 'detail',
      target: { page: 'main', item: 'showGridLines' },
    })
  })
})
