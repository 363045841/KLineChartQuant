// Retry-After 响应头解析：秒数、HTTP 日期与非法值。
import { describe, expect, it } from 'vitest'
import { parseRetryAfter } from '../provider-openai-compatible/http'

describe('parseRetryAfter', () => {
  it.each([
    ['0', undefined, 0],
    ['5', undefined, 5_000],
    ['1.5', undefined, 1_500],
    ['-5', 0, undefined],
    ['-0.1', undefined, undefined],
    ['Thu, 01 Jan 2026 00:00:30 GMT', Date.parse('2026-01-01T00:00:00Z'), 30_000],
    ['Thu, 01 Jan 2026 00:00:00 GMT', Date.parse('2026-01-01T00:01:00Z'), 0],
    [null, undefined, undefined],
    ['', undefined, undefined],
    ['not-a-date', undefined, undefined],
  ] as const)('parses Retry-After %s', (value, now, expected) => {
    expect(parseRetryAfter(value, now)).toBe(expected)
  })
})
