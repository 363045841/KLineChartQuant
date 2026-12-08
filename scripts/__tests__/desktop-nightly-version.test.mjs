/**
 * 校验夜间版本号的日期边界与 sha 规则，以及写回桌面包清单只改 version。
 */
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { nightlyVersion, shanghaiDate, writeDesktopVersion } from '../desktop-nightly-version.mjs'

test('日期按上海时区跨零点', () => {
  assert.equal(shanghaiDate(new Date('2026-12-08T15:59:00Z')), '20261208')
  assert.equal(shanghaiDate(new Date('2026-12-08T16:00:00Z')), '20261209')
})

test('版本号带上海日期与 7 位短 sha', () => {
  assert.equal(
    nightlyVersion('0.11.1', 'ABC1234DEADBEEF', '20261209'),
    '0.11.1-nightly.20261209.abc1234',
  )
})

test('基础版本本身是预发布时继续追加后缀', () => {
  assert.equal(
    nightlyVersion('0.11.0-alpha.4', 'abc1234def', '20261209'),
    '0.11.0-alpha.4-nightly.20261209.abc1234',
  )
})

test('非法 sha 直接拒绝', () => {
  assert.throws(() => nightlyVersion('0.11.1', 'xyz', '20261209'), /sha/)
})

test('写回清单只改 version', () => {
  const directory = mkdtempSync(join(tmpdir(), 'desktop-nightly-version-'))
  const manifest = join(directory, 'package.json')
  const record = { name: '@363045841yyt/klinechart-desktop', version: '0.11.1', private: true }
  writeFileSync(manifest, `${JSON.stringify(record, null, 2)}\n`)

  writeDesktopVersion('0.11.1-nightly.20261209.abc1234', manifest)

  assert.deepEqual(JSON.parse(readFileSync(manifest, 'utf8')), {
    ...record,
    version: '0.11.1-nightly.20261209.abc1234',
  })
})
