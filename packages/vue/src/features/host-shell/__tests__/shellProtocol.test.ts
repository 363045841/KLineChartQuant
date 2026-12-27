/**
 * 宿主桥协议校验测试：只有版本与字段严格匹配的消息才能进入应用状态。
 */
import { describe, expect, it } from 'vitest'
import {
  encodeShellReadyMessage,
  encodeShellSetFullscreenMessage,
  parseShellStateMessage,
} from '../impl/shellProtocol.js'

describe('shellProtocol', () => {
  it('encodes ready and absolute fullscreen commands with version', () => {
    expect(encodeShellReadyMessage()).toBe('{"v":1,"type":"ready"}')
    expect(encodeShellSetFullscreenMessage('req-1', true)).toBe(
      '{"v":1,"type":"fullscreen.set","requestId":"req-1","enabled":true}',
    )
  })

  it.each([
    [
      JSON.stringify({ v: 1, type: 'state', state: { fullscreen: true } }),
      { v: 1, type: 'state', state: { fullscreen: true } },
    ],
    [
      JSON.stringify({ v: 1, type: 'state', state: { fullscreen: false }, requestId: 'req-2' }),
      { v: 1, type: 'state', state: { fullscreen: false }, requestId: 'req-2' },
    ],
  ])('parses a valid state message %#', (raw, expected) => {
    expect(parseShellStateMessage(raw)).toEqual(expected)
  })

  it.each([
    null,
    1,
    'not json',
    '[]',
    JSON.stringify({ v: 2, type: 'state', state: { fullscreen: true } }),
    JSON.stringify({ v: 1, type: 'ready' }),
    JSON.stringify({ v: 1, type: 'state', state: null }),
    JSON.stringify({ v: 1, type: 'state', state: { fullscreen: 'true' } }),
    JSON.stringify({ v: 1, type: 'state', state: { fullscreen: true }, requestId: 7 }),
  ])('rejects invalid state payload %#', (raw) => {
    expect(parseShellStateMessage(raw)).toBeNull()
  })
})
