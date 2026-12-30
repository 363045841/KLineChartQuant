/**
 * 宿主网络桥协议测试：命令编码与回执解析必须严格匹配版本和字段。
 */
import { describe, expect, it } from 'vitest'
import {
  encodeHttpAbortMessage,
  encodeHttpRequestMessage,
  encodeStreamCloseMessage,
  encodeStreamOpenMessage,
  parseHostNetworkMessage,
} from '../impl/networkProtocol.js'

describe('networkProtocol', () => {
  it('encodes HTTP and SSE commands with version 2', () => {
    expect(
      JSON.parse(
        encodeHttpRequestMessage(
          'http-1',
          'http://192.168.10.5:8080/api/v2/market-data/sources/gotdx/probe',
          'GET',
          { 'X-Request-Id': 'req-1' },
        ),
      ),
    ).toEqual({
      v: 2,
      type: 'http.request',
      requestId: 'http-1',
      url: 'http://192.168.10.5:8080/api/v2/market-data/sources/gotdx/probe',
      method: 'GET',
      headers: { 'X-Request-Id': 'req-1' },
    })
    expect(
      JSON.parse(
        encodeHttpRequestMessage('http-2', 'https://example.com', 'POST', {}, '{"a":1}'),
      ),
    ).toMatchObject({ body: '{"a":1}', method: 'POST' })
    expect(JSON.parse(encodeHttpAbortMessage('http-1'))).toEqual({
      v: 2,
      type: 'http.abort',
      requestId: 'http-1',
    })
    expect(JSON.parse(encodeStreamOpenMessage('stream-1', 'http://127.0.0.1:8080/stream'))).toEqual(
      { v: 2, type: 'stream.open', requestId: 'stream-1', url: 'http://127.0.0.1:8080/stream' },
    )
    expect(JSON.parse(encodeStreamCloseMessage('stream-1'))).toEqual({
      v: 2,
      type: 'stream.close',
      requestId: 'stream-1',
    })
  })

  it.each([
    [
      { v: 2, type: 'http.response', requestId: 'http-1', status: 200, statusText: 'OK', body: '{}' },
      {
        type: 'http.response',
        requestId: 'http-1',
        status: 200,
        statusText: 'OK',
        body: '{}',
      },
    ],
    [
      { v: 2, type: 'http.error', requestId: 'http-1', kind: 'network', message: 'boom' },
      { type: 'http.error', requestId: 'http-1', kind: 'network', message: 'boom' },
    ],
    [
      { v: 2, type: 'stream.opened', requestId: 'stream-1' },
      { type: 'stream.opened', requestId: 'stream-1' },
    ],
    [
      { v: 2, type: 'stream.data', requestId: 'stream-1', data: '{"type":"quote"}' },
      { type: 'stream.data', requestId: 'stream-1', data: '{"type":"quote"}' },
    ],
    [
      { v: 2, type: 'stream.error', requestId: 'stream-1', message: 'ended' },
      { type: 'stream.error', requestId: 'stream-1', message: 'ended' },
    ],
  ])('parses a valid network event %#', (payload, expected) => {
    expect(parseHostNetworkMessage(JSON.stringify(payload))).toEqual(expected)
  })

  it.each([
    null,
    1,
    'not json',
    '[]',
    JSON.stringify({ v: 1, type: 'stream.opened', requestId: 'stream-1' }),
    JSON.stringify({ v: 2, type: 'state', state: { fullscreen: true } }),
    JSON.stringify({ v: 2, type: 'stream.opened', requestId: '' }),
    JSON.stringify({ v: 2, type: 'http.response', requestId: 'http-1', status: '200', statusText: 'OK', body: '' }),
    JSON.stringify({ v: 2, type: 'http.response', requestId: 'http-1', status: 99, statusText: 'OK', body: '' }),
    JSON.stringify({ v: 2, type: 'http.error', requestId: 'http-1', kind: 'unknown', message: 'x' }),
    JSON.stringify({ v: 2, type: 'stream.data', requestId: 'stream-1', data: 1 }),
    JSON.stringify({ v: 2, type: 'stream.error', requestId: 'stream-1' }),
  ])('rejects invalid network payload %#', (raw) => {
    expect(parseHostNetworkMessage(raw)).toBeNull()
  })
})
