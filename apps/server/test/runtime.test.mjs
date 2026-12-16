/** Node 产物验收：目录脚本、HTTP 读取、CRLF 实时帧、真实 Worker 与 SQLite 重启。 */
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { composeRoot } from '../dist/compose/root.js'
import { parseConfig } from '../dist/config.js'
import { createHttpHandlers } from '../dist/http/handlers.js'
import { createHttpServer } from '../dist/http/server.js'
import { createEventStream } from '../dist/node/eventStream.js'
import { createFolderScriptPersistence } from '../dist/node/folderScriptPersistence.js'
import { createSqliteAlertStore } from '../dist/node/sqliteAlertStore.js'

/** 启动一个只读 HTTP 服务并返回基地址；端口由系统分配。 */
async function listen(server) {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address()
  return `http://127.0.0.1:${port}`
}

/** 关闭服务并断开 fetch 的 keep-alive 连接，避免 close 等不到回调。 */
async function closeServer(server) {
  await new Promise((resolve) => {
    server.close(resolve)
    server.closeAllConnections()
  })
}

/** 发布一页固定的日线，供行情与指标读取共用。 */
function barResponse(bar) {
  return Response.json({
    data: { items: [bar], olderData: 'exhausted' },
    requestId: 'test-bars',
  })
}

test('reads directory scripts, serves bars and computes indicators through HTTP', {
  timeout: 60000,
}, async () => {
  const directory = await mkdtemp(join(tmpdir(), 'kline-server-'))
  const databasePath = join(directory, 'state.db')
  const scriptsDirectory = join(directory, 'scripts')
  const baseDirectory = join(directory, 'base')
  await mkdir(scriptsDirectory, { recursive: true })
  await mkdir(baseDirectory, { recursive: true })

  const sourceCapabilities = {
    instrumentTypes: ['stock'],
    bars: { periods: ['D'], adjustments: ['none'] },
    aggregations: ['original'],
    liveBars: true,
    timeShare: false,
  }
  const instrumentCapabilities = {
    bars: { periods: ['D'], adjustments: ['none'] },
    tradingCalendar: false,
    timeShare: false,
  }
  const instrument = {
    id: 'gotdx:stock:1:600519',
    source: 'gotdx',
    symbol: '600519',
    name: '600519',
    instrumentType: 'stock',
    exchange: 'SH',
    marketModelId: 'CN',
    providerRef: { market: 1, kind: 'stock' },
    capabilities: sourceCapabilities,
  }
  const listedInstrument = {
    id: instrument.id,
    sourceId: 'gotdx',
    symbol: instrument.symbol,
    name: instrument.name,
    instrumentType: instrument.instrumentType,
    exchange: instrument.exchange,
    marketModelId: instrument.marketModelId,
    providerRef: instrument.providerRef,
    capabilities: instrumentCapabilities,
  }
  const rule = {
    editorKind: 'script',
    id: 'rule',
    name: 'Rule',
    definitionId: 'script:scripts/test-alert',
    inputs: {},
    instrument,
    period: 'D',
    adjust: 'none',
    enabled: true,
    channels: ['in-app'],
    message: '{{message}}',
    createdAt: 0,
  }
  const streamed = Promise.withResolvers()
  const bar = { timestamp: 1767605400000, open: 1, high: 2, low: 1, close: 1 }

  const seed = createSqliteAlertStore({ filename: databasePath, maxLogs: 1000 })
  await seed.rules.put(rule)
  await seed.dispose()
  await writeFile(
    join(scriptsDirectory, 'test-alert.ts'),
    "defineAlert({version:2,name:'TestAlert',frequency:'once',onBar(){alert('fired')}})",
  )
  await writeFile(
    join(baseDirectory, 'test-indicator.ts'),
    "defineIndicator({version:2,name:'TestIndicator',position:Position.sub,onBar(){plot.Line(close,'close')}})",
  )

  // 健康探测只由宿主显式调用：装配与取数都不应触发 /probe，这里记录以便断言。
  const probes = []
  const errors = []
  const fetchImpl = async (input) => {
    const path = new URL(input).pathname
    if (path.endsWith('/probe')) {
      probes.push(path.split('/').at(-2))
      return Response.json({
        data: {
          protocolVersion: '2',
          status: 'online',
          checkedAt: Date.now(),
          marketModels: [
            {
              id: 'CN',
              timeZone: 'Asia/Shanghai',
              dayBoundary: { time: '00:00', zone: 'Asia/Shanghai' },
              sessions: [{ open: 570, close: 690 }],
              slotMinutes: 1,
              defaultAggregation: 'original',
              supportedAggregations: ['original'],
              pageLimit: 1000,
              tradingDays: [1, 2, 3, 4, 5],
            },
          ],
          capabilities: sourceCapabilities,
        },
        requestId: 'test-probe',
      })
    }
    if (path.endsWith('/instruments/search')) {
      return Response.json({ data: { items: [listedInstrument] }, requestId: 'test-search' })
    }
    if (path.endsWith('/bars')) return barResponse(bar)
    assert.match(path, /\/gotdx\/stream$/)
    const body = new ReadableStream({
      start(controller) {
        streamed.resolve(controller)
      },
    })
    return new Response(body, { headers: { 'content-type': 'text/event-stream' } })
  }
  const open = createEventStream(fetchImpl)
  const config = {
    port: 8787,
    databasePath,
    scriptsDirectory,
    scriptBaseDirectory: baseDirectory,
    sources: ['gotdx'],
    workers: 1,
    maxLogs: 1000,
  }
  let root
  let http
  try {
    root = await composeRoot(config, fetchImpl, open, (error) => errors.push(error))
    assert.equal(root.alerts.rules.peek().length, 1)
    assert.equal(root.alerts.rules.peek()[0].editorKind, 'script')
    assert.deepEqual(probes, [])

    http = createHttpServer(
      createHttpHandlers({
        runtime: root.runtime,
        alerts: root.alerts,
        indicators: root.indicators,
        startedAt: Date.now(),
      }),
    )
    const origin = await listen(http)

    const instruments = await (
      await fetch(`${origin}/instruments?source=gotdx&keyword=600519`)
    ).json()
    assert.equal(instruments.instruments.length, 1)
    assert.equal(instruments.instruments[0].id, instrument.id)

    const bars = await (
      await fetch(
        `${origin}/bars?source=gotdx&symbol=600519&instrumentId=${encodeURIComponent(instrument.id)}&period=D&adjust=none&limit=1`,
      )
    ).json()
    assert.equal(bars.data.length, 1)
    assert.equal(bars.instrument.id, instrument.id)
    assert.equal(bars.data[0].symbol, undefined)

    const catalog = await (await fetch(`${origin}/indicators`)).json()
    assert.ok(catalog.some((item) => item.id === 'script:base/test-indicator'))
    assert.ok(catalog.every((item) => item.id !== 'script:scripts/test-alert'))

    const series = await fetch(`${origin}/indicators/series`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        source: 'gotdx',
        symbol: '600519',
        instrumentId: instrument.id,
        period: 'D',
        adjust: 'none',
        definition: 'script:base/test-indicator',
      }),
    })
    assert.equal(series.status, 200)
    const reading = await series.json()
    assert.equal(reading.instrument.id, instrument.id)
    assert.equal(reading.view.series.columns[0].id, 'close')
    assert.equal(reading.view.series.rows.length, 1)

    const unknown = await fetch(`${origin}/indicators/series`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        source: 'gotdx',
        symbol: '600519',
        period: 'D',
        adjust: 'none',
        definition: 'missing',
      }),
    })
    assert.equal(unknown.status, 404)
    assert.equal((await unknown.json()).error, 'INDICATOR_NOT_FOUND')

    const invalidPeriod = await fetch(
      `${origin}/bars?source=gotdx&symbol=600519&period=2min&adjust=none`,
    )
    assert.equal(invalidPeriod.status, 400)

    const controller = await streamed.promise
    const delivered = Promise.withResolvers()
    const unsubscribe = root.alerts.subscribeNotifications('in-app', (trigger) =>
      delivered.resolve(trigger),
    )
    try {
      const frame = {
        seq: 1,
        ts: Date.now(),
        type: 'bar',
        state: 'closed',
        instrumentId: instrument.id,
        bar: { ...bar, close: 2 },
      }
      controller.enqueue(new TextEncoder().encode(`data: ${JSON.stringify(frame)}\r\n\r\n`))
      const timeout = AbortSignal.timeout(3000)
      const trigger = await Promise.race([
        delivered.promise,
        new Promise((_, reject) =>
          timeout.addEventListener('abort', () => reject(timeout.reason), { once: true }),
        ),
      ])
      assert.equal(trigger.message, 'fired')
      assert.equal(trigger.ruleId, rule.id)
      assert.equal(root.alerts.triggers.peek().length, 1)
    } finally {
      unsubscribe()
    }
    await closeServer(http)
    http = undefined
    await root.dispose()
    root = await composeRoot(config, fetchImpl, open, (error) => errors.push(error))
    assert.equal(root.alerts.list({ status: 'triggered' }).length, 1)
    assert.equal(root.alerts.triggers.peek().length, 1)
    assert.deepEqual(errors, [])
  } finally {
    if (http) await closeServer(http)
    await root?.dispose()
    await rm(directory, { recursive: true, force: true })
  }
})

test('rejects duplicate script names across the two roots', { timeout: 60000 }, async () => {
  const directory = await mkdtemp(join(tmpdir(), 'kline-server-'))
  const scriptsDirectory = join(directory, 'scripts')
  const baseDirectory = join(directory, 'base')
  await mkdir(scriptsDirectory, { recursive: true })
  await mkdir(baseDirectory, { recursive: true })
  const source =
    "defineIndicator({version:2,name:'Duplicate',position:Position.sub,onBar(){plot.Line(close,'close')}})"
  await writeFile(join(scriptsDirectory, 'duplicate.ts'), source)
  await writeFile(join(baseDirectory, 'duplicate.ts'), source)
  const config = {
    port: 8787,
    databasePath: join(directory, 'state.db'),
    scriptsDirectory,
    scriptBaseDirectory: baseDirectory,
    sources: ['gotdx'],
    workers: 1,
    maxLogs: 1000,
  }
  try {
    await assert.rejects(
      composeRoot(
        config,
        async () => Response.json({}),
        createEventStream(async () => new Response()),
        () => {},
      ),
      /脚本定义注册失败/,
    )
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})

test('requires an explicit positive --max-logs', async () => {
  const base = [
    '--port=8787',
    '--db=state.db',
    '--scripts=scripts',
    '--workers=1',
    '--sources=gotdx',
  ]
  assert.throws(() => parseConfig(base), /Missing required flag: --max-logs/)
  assert.equal(parseConfig([...base, '--max-logs=250']).maxLogs, 250)
  for (const invalid of ['0', '-1', '1.5', 'abc']) {
    assert.throws(
      () => parseConfig([...base, `--max-logs=${invalid}`]),
      /--max-logs must be a positive integer/,
    )
  }
})

test('treats --script-base as optional', async () => {
  const flags = [
    '--port=8787',
    '--db=state.db',
    '--scripts=scripts',
    '--workers=1',
    '--sources=gotdx',
    '--max-logs=10',
  ]
  assert.equal(parseConfig(flags).scriptBaseDirectory, undefined)
  assert.equal(parseConfig([...flags, '--script-base=base']).scriptBaseDirectory, 'base')
})

test('rejects runtime script writes', async () => {
  const persistence = createFolderScriptPersistence({ roots: [] })
  await assert.rejects(persistence.save({ scripts: [], folders: [] }), /只读来源/)
})
