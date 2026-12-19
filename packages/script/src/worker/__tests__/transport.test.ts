/** 通信契约验收：显式变化编码、增量往返、历史替换与真实线程生命周期。 */
import type { Bar, ComputeChange, IndicatorSeries } from '@363045841yyt/klinechart-plot-contracts'
import { describe, expect, it, vi } from 'vitest'
import { SCRIPT_WORKER_PROTOCOL_ERROR_CODES, ScriptWorkerProtocolError } from '../../errors.js'
import { prepareNative } from '../../__tests__/backends.js'
import { createNodeScriptWorker } from './helpers/nodeScriptWorker.js'
import { encodeRunInput, inputTransferList, ScriptInputState } from '../transport/impl/input.js'
import { packIndicatorSeries, unpackIndicatorSeries } from '../transport/impl/series.js'
import type { BarPatch, RunInputPatch } from '../transport/types.js'
import { NodeScriptWorker } from './nodeWorker.js'

const BAR_BYTES = 7 * Float64Array.BYTES_PER_ELEMENT

/** 不替换计算或传输实现；只构造各边界情况所需的输入根。 */
function bar(time: number, close = 10): Bar {
  return { time, open: 10, high: Math.max(10, close), low: Math.min(10, close), close, volume: 2 }
}

/** 构造真实线程测试使用的行情序列；默认每根收盘 10。 */
function threadBars(length: number, closeAt: (index: number) => number = () => 10): Bar[] {
  return Array.from({ length }, (_, index) => {
    const close = closeAt(index)
    return {
      time: index * 60000,
      open: Math.min(10, close),
      high: Math.max(10, close),
      low: Math.min(10, close),
      close,
      volume: 1,
      closed: true,
    }
  })
}

/** 把发送帧按结构化克隆的语义转移一次。 */
function transfer(input: ReturnType<typeof encodeRunInput>) {
  return structuredClone(input, { transfer: inputTransferList(input) })
}

/** 断言解码抛出协议错误并返回它；其他异常直接向上抛。 */
function decodeProtocolError(state: ScriptInputState, patch: RunInputPatch): ScriptWorkerProtocolError {
  try {
    state.decode(transfer(patch))
  } catch (error) {
    if (error instanceof ScriptWorkerProtocolError) return error
    throw error
  }
  throw new Error('expected ScriptWorkerProtocolError')
}

/** 主序列 2 根、单快照 1 根的固定状态。 */
function pinnedState(): ScriptInputState {
  const state = new ScriptInputState()
  state.decode(
    transfer(
      encodeRunInput(
        {
          bars: [bar(1), bar(2)],
          change: { kind: 'reset', start: 0, revision: 0 },
          context: {
            symbol: 'BTCUSDT',
            snapshots: [
              { id: 'minute', bars: [bar(1)], change: { kind: 'reset', start: 0, revision: 0 } },
            ],
          },
        },
        false,
      ),
    ),
  )
  return state
}

/** 直接构造带指定长度数值块的补丁，用于验证校验分支而不依赖编码器。 */
function rawPatch(change: ComputeChange, length: number, byteLength = BAR_BYTES): BarPatch {
  return { change, length, buffer: new ArrayBuffer(byteLength) }
}

const INVALID_PATCHES: ReadonlyArray<readonly [string, RunInputPatch]> = [
  ['主序列起点越界', { bars: rawPatch({ kind: 'append', start: 5, revision: 1 }, 3) }],
  ['reset 起点非 0', { bars: rawPatch({ kind: 'reset', start: 1, revision: 1 }, 1) }],
  ['buffer 长度不匹配', { bars: rawPatch({ kind: 'reset', start: 0, revision: 1 }, 1, 0) }],
  [
    '快照非法不污染主序列',
    {
      bars: rawPatch({ kind: 'reset', start: 0, revision: 1 }, 1),
      context: {
        symbol: 'BTCUSDT',
        snapshots: [
          { id: 'minute', bars: rawPatch({ kind: 'append', start: 5, revision: 1 }, 2) },
        ],
      },
    },
  ],
]

describe('Worker input synchronization', () => {
  it.each<{ name: string; seed: readonly Bar[]; change: ComputeChange; next: readonly Bar[] }>([
    { name: 'reset 全量', seed: [], change: { kind: 'reset', start: 0, revision: 1 }, next: [bar(1), bar(2)] },
    { name: 'append 尾段', seed: [bar(1), bar(2)], change: { kind: 'append', start: 2, revision: 1 }, next: [bar(1), bar(2), bar(3)] },
    { name: 'replace 后缀', seed: [bar(1), bar(2), bar(3)], change: { kind: 'replace', start: 0, revision: 1 }, next: [bar(1, 20), bar(2, 21), bar(3, 22)] },
  ])('$name：发送变化段并在解码后还原完整序列', ({ seed, change, next }) => {
    const state = new ScriptInputState()
    if (seed.length > 0) {
      state.decode(transfer(encodeRunInput({ bars: seed, change: { kind: 'reset', start: 0, revision: 0 } }, false)))
    }
    const patch = encodeRunInput({ bars: next, change }, false)
    const from = change.kind === 'reset' ? 0 : change.start
    expect(patch.bars.buffer.byteLength).toBe((next.length - from) * BAR_BYTES)
    expect(state.decode(transfer(patch)).bars).toStrictEqual(next)
  })

  it('sends a single bar on update and keeps the receiver snapshot independent', () => {
    const receiver = new ScriptInputState()
    const bars = [bar(1), bar(2)]
    receiver.decode(
      transfer(encodeRunInput({ bars, change: { kind: 'reset', start: 0, revision: 0 } }, false)),
    )
    const changed = [bars[0]!, bar(2, 11)]
    const update = encodeRunInput(
      { bars: changed, change: { kind: 'update', start: 1, revision: 1 } },
      false,
    )
    expect(update.bars.buffer.byteLength).toBe(BAR_BYTES)
    const decoded = receiver.decode(transfer(update)).bars
    expect(decoded).toStrictEqual(changed)
    // 调用方之后修改自己的数组，不应影响已解码的副本。
    changed[1]!.close = 99
    expect(decoded[1]!.close).toBe(11)
  })

  it('encodes each request snapshot with its own change', () => {
    const receiver = new ScriptInputState()
    const context = {
      symbol: 'BTCUSDT',
      snapshots: [
        { id: 'minute', bars: [bar(1)], change: { kind: 'reset' as const, start: 0, revision: 0 } },
      ],
    }
    const first = encodeRunInput(
      { bars: [bar(1)], change: { kind: 'reset', start: 0, revision: 0 }, context },
      false,
    )
    expect(receiver.decode(transfer(first)).context).toStrictEqual(context)

    const nextContext = {
      ...context,
      snapshots: [
        {
          id: 'minute',
          bars: [bar(1), bar(2)],
          change: { kind: 'append' as const, start: 1, revision: 1 },
        },
      ],
    }
    const next = encodeRunInput(
      { bars: [bar(1)], change: { kind: 'update', start: 0, revision: 1 }, context: nextContext },
      false,
    )
    expect(next.context?.snapshots[0]?.bars.buffer.byteLength).toBe(BAR_BYTES)
    expect(receiver.decode(transfer(next)).context?.snapshots[0]?.bars).toStrictEqual([
      bar(1),
      bar(2),
    ])
  })

  it('未携带 context 的运行时保留已有跨周期快照', () => {
    const state = pinnedState()
    state.decode(
      transfer(
        encodeRunInput(
          { bars: [bar(1), bar(2)], change: { kind: 'update', start: 1, revision: 1 } },
          false,
        ),
      ),
    )
    const resumed = encodeRunInput(
      {
        bars: [bar(1), bar(2)],
        change: { kind: 'update', start: 1, revision: 2 },
        context: {
          symbol: 'BTCUSDT',
          snapshots: [
            {
              id: 'minute',
              bars: [bar(1), bar(2)],
              change: { kind: 'append', start: 1, revision: 1 },
            },
          ],
        },
      },
      false,
    )
    expect(state.decode(transfer(resumed)).context?.snapshots[0]?.bars).toStrictEqual([
      bar(1),
      bar(2),
    ])
  })

  it.each(INVALID_PATCHES)('校验失败不修改状态：%s', (_name, patch) => {
    const state = pinnedState()
    expect(decodeProtocolError(state, patch).code).toBe(
      SCRIPT_WORKER_PROTOCOL_ERROR_CODES.INVALID_PATCH,
    )
    // 后续合法 append 依赖主序列仍为 2 根；若非法补丁已修改状态，这一步会失败。
    const followUp = encodeRunInput(
      { bars: [bar(1), bar(2), bar(3)], change: { kind: 'append', start: 2, revision: 2 } },
      false,
    )
    expect(state.decode(transfer(followUp)).bars).toStrictEqual([bar(1), bar(2), bar(3)])
  })
})

describe('Worker drawing transport', () => {
  it('patches only the tail and preserves the untouched prefix', () => {
    const plot = {
      kind: 'line' as const,
      id: 'line',
      label: 'line',
      visible: true,
      offset: 0,
      size: 'auto' as const,
      dash: [] as number[],
      data: [
        { value: 1, color: 'inherit' },
        { value: 2, color: 'inherit' },
        { value: 3, color: 'inherit' },
      ],
    }
    const series: IndicatorSeries = { plots: [plot], fills: [] }
    const previous = unpackIndicatorSeries(packIndicatorSeries(series))
    const next: IndicatorSeries = {
      ...series,
      plots: [
        {
          ...plot,
          data: [plot.data[0], { value: 20, color: 'inherit' }, { value: 30, color: 'inherit' }],
        },
      ],
    }
    const patch = packIndicatorSeries(next, 1)
    expect(patch.buffer.byteLength).toBeLessThan(packIndicatorSeries(next).buffer.byteLength)
    const patched = unpackIndicatorSeries(patch, previous)
    const prior = previous.plots[0]!
    const result = patched.plots[0]!
    if (result.kind !== 'line' || prior.kind !== 'line') throw new TypeError('expected line')
    expect(result.data[0]).toBe(prior.data[0])
    expect(result.data[1]).toMatchObject({ value: 20 })
    expect(result.data[2]).toMatchObject({ value: 30 })
  })

  it('roundtrips real script scalar, OHLC, fills, boxes, labels and lines', () => {
    const script = prepareNative(`defineIndicator({ version: 2,name:'Wire',position:Position.main,onBar(){
      const a=plot.Line(close,'a');const b=plot.Line(close[0]+1,'b');
      fill(a,b,Color.red);plot.Candle(open,high,low,close,'ohlc');
      box.new({left:barIndex,right:barIndex+1,top:high[0],bottom:low[0]});
      label.new({x:barIndex,y:close[0],text:'价格'});
      line.new(barIndex,low[0],barIndex+1,high[0]);
    }})`)
    const original = script.run([bar(1), bar(2, 12)])
    const snapshot = structuredClone(original)
    const packed = packIndicatorSeries(original)
    const received = structuredClone(packed, { transfer: [packed.buffer] })
    expect(packed.buffer.byteLength).toBe(0)
    expect(unpackIndicatorSeries(received)).toStrictEqual(snapshot)
    expect(original).toStrictEqual(snapshot)
  })

  it('preserves gaps, NaN, optional fields and independent drawing styles', () => {
    const series: IndicatorSeries = {
      plots: [
        {
          kind: 'line',
          id: 'line',
          label: 'line',
          visible: true,
          offset: -1,
          size: 'auto',
          dash: [],
          data: [
            undefined,
            { value: NaN, color: 'inherit' },
            { value: -0, color: 'inherit', textColor: 'inherit' },
          ],
        },
      ],
      fills: [
        { id: 'fill', from: 'line', to: 'line', visible: true, colors: [null, 'inherit', null] },
      ],
      drawings: Array.from({ length: 2 }, (_, index) => ({
        id: String(index),
        kind: 'rectangle',
        paneId: 'main',
        visible: true,
        zIndex: index,
        style: { stroke: 'inherit', fill: 'inherit' },
        params: {},
        anchors: [
          { id: 'a', price: 2, time: '2026-11-06' },
          { id: 'b', type: 'point', time: 3, logicalIndex: 1, price: 4 },
        ],
      })),
    }
    const packed = packIndicatorSeries(series)
    expect(packed.drawings?.metadata).toHaveLength(1)
    const result = unpackIndicatorSeries(packed)
    expect(result).toStrictEqual(series)
    result.drawings![0]!.style.stroke = 'currentColor'
    expect(result.drawings![1]!.style.stroke).toBe('inherit')
    expect(series.drawings![0]!.style.stroke).toBe('inherit')
  })
})

it('keeps revision continuity across real thread calculations and failures', async () => {
  const transfers: number[][] = []
  const detached: boolean[] = []
  class TransferWorker extends NodeScriptWorker {
    /** 记录实际发出的字节数与转移后的所有权状态。 */
    override postMessage(message: unknown, transfer: readonly ArrayBuffer[] = []): void {
      if (transfer.length) transfers.push(transfer.map((buffer) => buffer.byteLength))
      super.postMessage(message, transfer)
      if (transfer.length) detached.push(transfer.every((buffer) => buffer.byteLength === 0))
    }
  }
  const worker = createNodeScriptWorker({ thread: () => new TransferWorker() })
  const bars = threadBars(1500, (index) => index)
  const source = `defineIndicator({ version: 2,name:'WireLifecycle',position:Position.main,onBar(){
    if(close[0]<0) throw new Error('invalid-price');plot.Line(close,'close');
  }})`
  try {
    await worker.prepare('wire', source, [], true)
    expect(
      (
        await worker.run('wire', {
          bars,
          change: { kind: 'reset', start: 0, revision: 0 },
        })
      ).series.plots[0]?.data.at(-1),
    ).toEqual({ value: 1499, color: '@blue' })
    const fullBytes = transfers.at(-1)![0]!
    expect(fullBytes).toBeGreaterThan(0)

    bars[1499]!.close = 1500
    expect(
      (
        await worker.run('wire', {
          bars,
          change: { kind: 'update', start: 1499, revision: 1 },
        })
      ).series.plots[0]?.data.at(-1),
    ).toEqual({ value: 1500, color: '@blue' })
    expect(transfers.at(-1)![0]).toBeLessThan(fullBytes)

    // 失败输入先从 1500 根截断到 20 根并写入负收盘价；脚本抛错后宿主清空基点，下一轮必须整帧重建。
    const failing = threadBars(20, (index) => (index === 19 ? -1 : index))
    await expect(
      worker.run('wire', { bars: failing, change: { kind: 'update', start: 19, revision: 2 } }),
    ).rejects.toThrow('invalid-price')
    bars[1499]!.close = 1501
    expect(
      (
        await worker.run('wire', {
          bars,
          change: { kind: 'update', start: 1499, revision: 3 },
        })
      ).series.plots[0]?.data.at(-1),
    ).toEqual({ value: 1501, color: '@blue' })
    expect(transfers.at(-1)![0]).toBe(fullBytes)

    // 修订号断层来自合并窗口丢弃的中间版本，不代表数据断裂：仍走增量。
    await worker.run('wire', {
      bars,
      change: { kind: 'update', start: 1499, revision: 99 },
    })
    expect(transfers.at(-1)![0]).toBeLessThan(fullBytes)

    await worker.release('wire')
    await worker.prepare('wire', source, [], true)
    const context = {
      symbol: 'BTCUSDT',
      snapshots: [
        { id: 'lower', bars, change: { kind: 'reset' as const, start: 0, revision: 0 } },
      ],
    }
    await worker.run('wire', {
      bars,
      change: { kind: 'reset', start: 0, revision: 0 },
      context,
    })
    expect(transfers.at(-1)).toHaveLength(2)
    expect(detached.every(Boolean)).toBe(true)
    expect(bars[1499]!.close).toBe(1501)
  } finally {
    worker.dispose()
    vi.unstubAllGlobals()
  }
})

it('keeps different script sequences isolated on one worker thread', async () => {
  const bars = threadBars(1200)
  const source = `defineIndicator({version:2,name:'SharedThread',position:Position.main,onBar(){plot.Line(close,'close')}})`
  const worker = createNodeScriptWorker()
  try {
    await worker.prepare('long', source, [], true)
    await worker.prepare('short', source, [], true)
    await worker.run('long', { bars, change: { kind: 'reset', start: 0, revision: 0 } })
    await worker.run('short', {
      bars: bars.slice(0, 20),
      change: { kind: 'reset', start: 0, revision: 1 },
    })
    const result = await worker.run('long', {
      bars,
      change: { kind: 'update', start: 1199, revision: 2 },
    })
    expect(result.series.plots[0]?.data).toHaveLength(1200)
  } finally {
    worker.dispose()
  }
})
