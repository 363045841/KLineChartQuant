/**
 * 警报模板：占位符取值、格式与未知占位符的保留语义。
 */
import { describe, expect, it } from 'vitest'
import {
  createAlertTemplateValues,
  type AlertTemplateInput,
  renderAlertTemplate,
} from '../template.js'

const INPUT: AlertTemplateInput = {
  ticker: 'BTCUSDT',
  exchange: 'BINANCE',
  interval: 'D',
  name: '价格上穿',
  message: 'Crossing 100',
  bar: { open: 101.234, high: 102.5, low: 99.5, close: 100.1, volume: 12_345 },
  barTime: Date.UTC(2026, 0, 2, 3, 4, 5),
  firedAt: Date.UTC(2026, 0, 2, 3, 5, 6),
  condition: '上穿',
  level: 100,
}

describe('alert template', () => {
  it('renders every supported token', () => {
    const values = createAlertTemplateValues(INPUT)
    expect(
      renderAlertTemplate(
        '{{ticker}} {{exchange}} {{interval}} {{name}} {{open}} {{high}} {{low}} {{close}} {{volume}} {{condition}} {{level}} {{message}}',
        values,
      ),
    ).toBe('BTCUSDT BINANCE D 价格上穿 101.23 102.50 99.50 100.10 1.23万 上穿 100.00 Crossing 100')
  })

  it('formats price tokens with the instrument precision', () => {
    const values = createAlertTemplateValues({ ...INPUT, priceDecimals: 5 })
    expect(renderAlertTemplate('{{close}} {{level}}', values)).toBe('100.10000 100.00000')
  })

  it('formats time tokens as local date time', () => {
    const values = createAlertTemplateValues(INPUT)
    expect(renderAlertTemplate('{{time}}', values)).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/)
    expect(renderAlertTemplate('{{timenow}}', values)).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/)
  })

  it('keeps unknown and case-mismatched tokens literal', () => {
    const values = createAlertTemplateValues(INPUT)
    expect(renderAlertTemplate('{{unknown}} {{Ticker}} {{ticker}}', values)).toBe(
      '{{unknown}} {{Ticker}} BTCUSDT',
    )
  })

  it('keeps optional tokens literal when the event does not provide them', () => {
    const values = createAlertTemplateValues({
      ticker: INPUT.ticker,
      exchange: INPUT.exchange,
      interval: INPUT.interval,
      name: INPUT.name,
      message: INPUT.message,
      bar: INPUT.bar,
      barTime: INPUT.barTime,
      firedAt: INPUT.firedAt,
    })
    expect(renderAlertTemplate('{{condition}} {{level}} {{ticker}}', values)).toBe(
      '{{condition}} {{level}} BTCUSDT',
    )
  })
})
