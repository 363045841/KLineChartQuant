/**
 * 布局周期迁移：主品种、指标/绘图的周期可见性与视口键都要换成新写法。
 */
import { describe, expect, it } from 'vitest'
import type { LayoutDocument } from '../types.js'
import { LAYOUT_DOCUMENT_VERSION } from '../types.js'
import { withLegacyLayoutSymbol } from '../impl/layoutSymbol.js'
import { migrateLayoutPeriods } from '../impl/migratePeriods.js'

/** 旧版本布局文档：所有周期位置都写描述性周期名。 */
function legacyDocument(): LayoutDocument {
  const document: LayoutDocument = JSON.parse(`{
    "version": ${LAYOUT_DOCUMENT_VERSION},
    "currentSymbol": {
      "instrument": {
        "id": "binance:spot:BTCUSDT",
        "source": "binance",
        "symbol": "BTCUSDT",
        "name": "BTC / USDT",
        "exchange": "BINANCE",
        "capabilities": {
          "bars": { "periods": ["1min", "daily"], "adjustments": ["none"] }
        }
      },
      "period": "daily",
      "adjust": "none"
    },
    "workspaces": {
      "kline": {
        "instances": [
          {
            "instanceId": "i",
            "indicatorId": "x",
            "paneId": "main",
            "ordinal": 0,
            "timeframeVisibility": { "mode": "above", "period": "daily" },
            "params": {}
          }
        ],
        "paneSpecs": [],
        "paneScaleTypes": {}
      },
      "timeshare": { "instances": [], "paneSpecs": [], "paneScaleTypes": {} }
    },
    "panePriceAxisModes": {},
    "viewport": { "binance:spot:BTCUSDT:daily": { "fromTime": 1, "toTime": 2 } },
    "drawings": [
      {
        "id": "d",
        "kind": "trend-line",
        "paneId": "main",
        "timeframeVisibility": { "mode": "below", "period": "weekly" }
      }
    ]
  }`)
  return withLegacyLayoutSymbol(document, document.currentSymbol)
}

describe('layout period migration', () => {
  it('迁移主品种、能力、可见性与视口键', () => {
    const migrated = migrateLayoutPeriods(legacyDocument())
    expect(migrated.version).toBe(LAYOUT_DOCUMENT_VERSION)
    expect(migrated.currentSymbol).toEqual({
      source: 'binance', instrumentId: 'binance:spot:BTCUSDT', symbol: 'BTCUSDT', period: 'D', adjust: 'none',
    })
    expect(migrated.workspaces.kline.instances[0]?.timeframeVisibility).toEqual({
      mode: 'above',
      period: 'D',
    })
    expect(migrated.drawings?.[0]?.timeframeVisibility).toEqual({
      mode: 'below',
      period: 'W',
    })
    expect(Object.keys(migrated.viewport ?? {})).toEqual(['binance:spot:BTCUSDT:D'])
  })

  it('没有旧值时返回入参本身', () => {
    const migrated = migrateLayoutPeriods(legacyDocument())
    expect(migrateLayoutPeriods(migrated)).toBe(migrated)
  })
})
