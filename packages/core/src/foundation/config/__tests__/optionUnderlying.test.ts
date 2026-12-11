/** 品种到期权标的映射的验收：脚本只读结果，映射缺失一律不猜。 */
import { describe, expect, it } from 'vitest'
import { resolveOptionUnderlying } from '../optionUnderlying.js'

describe('品种到期权标的映射', () => {
  it.each([
    ['BTCUSDT', 'BTC'],
    ['BTCUSDT.P', 'BTC'],
    [' btcusdt.p ', 'BTC'],
    ['ETHUSDT', 'ETH'],
    ['SOLUSDT.P', 'SOL'],
    ['BNBUSDT', 'BNB'],
    ['XRPUSDT', 'XRP'],
  ])('%s → %s', (symbol, expected) => {
    expect(resolveOptionUnderlying(symbol)).toBe(expected)
  })

  // XAUUSD 目前没有期权源：登记成标的会让脚本把「不支持」误当成「没数据」。
  it.each([['AAPL'], ['0700.HK'], ['BTCUSD'], ['BTC'], ['XAUUSD'], [''], ['   ']])(
    '没有映射的品种 %s 返回 null，不按前缀或相似代码猜',
    (symbol) => {
      expect(resolveOptionUnderlying(symbol)).toBeNull()
    },
  )
})
