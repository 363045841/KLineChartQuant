/**
 * SQLite 警报存储：规则与触发记录各一张表。
 *
 * 触发记录由自增主键排序，追加与裁剪在同一事务内完成；规则一行一条。
 */
import { DatabaseSync, type SQLOutputValue } from 'node:sqlite'
import {
  type AlertChannel,
  type AlertRule,
  type AlertRuleId,
  type AlertRuleRepository,
  type AlertStore,
  type AlertTrigger,
  type AlertTriggerDraft,
  type AlertTriggerRepository,
  type AlertTriggerWindow,
  isInstrumentDescriptor,
  isScriptAlertFrequency,
  migrateLegacyInstrument,
  migrateLegacyPeriod,
} from '@363045841yyt/klinechart-core/node'

/** 规则字段的派生类型：本文件只做存储映射，不另立契约。 */
type CalculationInputs = AlertRule['inputs']
type InstrumentDescriptor = AlertRule['instrument']

/** 建表语句；索引只保留按规则与时间回查需要的两条。 */
const SCHEMA = `
CREATE TABLE IF NOT EXISTS alert_rules (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  editor_kind TEXT NOT NULL CHECK (editor_kind IN ('price-alert', 'script')),
  definition_id TEXT NOT NULL,
  inputs TEXT NOT NULL,
  instrument TEXT NOT NULL,
  period TEXT NOT NULL,
  adjust TEXT NOT NULL,
  message TEXT NOT NULL,
  channels TEXT NOT NULL,
  enabled INTEGER NOT NULL,
  frequency TEXT,
  completed_at INTEGER,
  cooldown_ms INTEGER,
  expires_at INTEGER,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS alert_triggers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  rule_id TEXT NOT NULL,
  triggered_at INTEGER NOT NULL,
  bar_time INTEGER NOT NULL,
  ticker TEXT NOT NULL,
  period TEXT NOT NULL,
  price REAL NOT NULL,
  message TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_alert_triggers_rule ON alert_triggers(rule_id, id DESC);
`

export interface SqliteAlertStoreOptions {
  readonly filename: string
  /** 触发记录的全局滚动窗口。 */
  readonly maxLogs: number
}

/** 数据迁移版本；写在 SQLite 的 user_version 里，只升不降。 */
const DATA_VERSION = 1

/** 读取已执行的数据迁移版本。 */
function readDataVersion(database: DatabaseSync): number {
  const row = database.prepare('PRAGMA user_version').get()
  return row === undefined ? 0 : numeric(row.user_version)
}

/**
 * 一次性把旧周期写法迁移成 TV/Pine 写法；规则与触发记录在同一事务内改写。
 *
 * @param database 已建表的连接
 */
function migrateLegacyPeriods(database: DatabaseSync): void {
  if (readDataVersion(database) >= DATA_VERSION) return
  const rules = database.prepare('SELECT id, period, instrument FROM alert_rules').all()
  const triggers = database.prepare('SELECT id, period FROM alert_triggers').all()
  const updateRule = database.prepare(
    'UPDATE alert_rules SET period = ?, instrument = ? WHERE id = ?',
  )
  const updateTrigger = database.prepare('UPDATE alert_triggers SET period = ? WHERE id = ?')
  database.exec('BEGIN')
  try {
    for (const row of rules) {
      const instrument = migrateLegacyInstrument(toInstrument(parseJson(text(row.instrument))))
      updateRule.run(
        migrateLegacyPeriod(text(row.period)),
        JSON.stringify(instrument),
        text(row.id),
      )
    }
    for (const row of triggers) {
      updateTrigger.run(migrateLegacyPeriod(text(row.period)), numeric(row.id))
    }
    database.exec(`PRAGMA user_version = ${DATA_VERSION}`)
    database.exec('COMMIT')
  } catch (error) {
    database.exec('ROLLBACK')
    throw error
  }
}

type Row = Record<string, SQLOutputValue>

/** 读取非空文本列；结构与写入端一致，损坏时明确失败。 */
function text(value: SQLOutputValue | undefined): string {
  if (typeof value !== 'string') throw new Error('Alert row is missing a text column')
  return value
}

/** 读取数值列；SQLite 可能把整数返回成 bigint。 */
function numeric(value: SQLOutputValue | undefined): number {
  if (typeof value === 'number') return value
  if (typeof value === 'bigint') return Number(value)
  throw new Error('Alert row is missing a numeric column')
}

function optionalNumber(value: SQLOutputValue | undefined): number | undefined {
  return value === null || value === undefined ? undefined : numeric(value)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** 反序列化脚本参数；只接受标量与嵌套记录。 */
function toInputs(value: unknown): CalculationInputs {
  if (!isRecord(value)) throw new Error('Alert inputs must be an object')
  return value as CalculationInputs
}

/** 反序列化品种描述；缺字段直接失败，不做兜底。 */
function toInstrument(value: unknown): InstrumentDescriptor {
  if (!isInstrumentDescriptor(value)) {
    throw new Error('Alert instrument must be a complete descriptor')
  }
  return value
}

/** 反序列化投递渠道；未知渠道直接失败。 */
function toChannels(value: unknown): readonly AlertChannel[] {
  if (!Array.isArray(value)) throw new Error('Alert channels must be an array')
  return value.map((channel) => {
    if (channel !== 'in-app' && channel !== 'sound') {
      throw new Error(`Unknown alert channel: ${String(channel)}`)
    }
    return channel
  })
}

/** 解析一段 JSON 列；损坏即抛错。 */
function parseJson(source: string): unknown {
  return JSON.parse(source)
}

function decodeRule(row: Row): AlertRule {
  const cooldown = optionalNumber(row.cooldown_ms)
  const expires = optionalNumber(row.expires_at)
  const completed = optionalNumber(row.completed_at)
  const editorKind = row.editor_kind
  if (editorKind !== 'price-alert' && editorKind !== 'script') {
    throw new Error('Invalid alert editor kind in storage')
  }
  const frequency = row.frequency
  if (frequency !== null && !isScriptAlertFrequency(frequency)) {
    throw new Error('Invalid alert frequency in storage')
  }
  return Object.freeze({
    id: text(row.id),
    name: text(row.name),
    editorKind,
    definitionId: text(row.definition_id),
    inputs: toInputs(parseJson(text(row.inputs))),
    instrument: toInstrument(parseJson(text(row.instrument))),
    period: text(row.period),
    adjust: text(row.adjust),
    message: text(row.message),
    channels: toChannels(parseJson(text(row.channels))),
    enabled: numeric(row.enabled) === 1,
    ...(frequency === null ? {} : { frequency }),
    ...(completed === undefined ? {} : { completedAt: completed }),
    ...(cooldown === undefined ? {} : { cooldownMs: cooldown }),
    ...(expires === undefined ? {} : { expiresAt: expires }),
    createdAt: numeric(row.created_at),
  })
}

function decodeTrigger(row: Row): AlertTrigger {
  return Object.freeze({
    id: numeric(row.id),
    ruleId: text(row.rule_id),
    triggeredAt: numeric(row.triggered_at),
    barTime: numeric(row.bar_time),
    ticker: text(row.ticker),
    period: text(row.period),
    price: numeric(row.price),
    message: text(row.message),
  })
}

/**
 * 打开 SQLite 警报存储。
 *
 * @param options - 数据库文件与触发记录窗口
 * @returns 规则与触发仓库共用一条连接
 */
export function createSqliteAlertStore(options: SqliteAlertStoreOptions): AlertStore {
  const database = new DatabaseSync(options.filename)
  database.exec('PRAGMA journal_mode = WAL')
  database.exec(SCHEMA)
  const columns = new Set(database.prepare('PRAGMA table_info(alert_rules)').all().map((row) => row.name))
  if (!columns.has('frequency')) database.exec('ALTER TABLE alert_rules ADD COLUMN frequency TEXT')
  if (!columns.has('completed_at')) database.exec('ALTER TABLE alert_rules ADD COLUMN completed_at INTEGER')
  migrateLegacyPeriods(database)

  const listRules = database.prepare('SELECT * FROM alert_rules ORDER BY created_at ASC, id ASC')
  const putRule = database.prepare(`
    INSERT INTO alert_rules
      (id, name, editor_kind, definition_id, inputs, instrument, period, adjust, message, channels, enabled, frequency, completed_at, cooldown_ms, expires_at, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      name = excluded.name,
      editor_kind = excluded.editor_kind,
      definition_id = excluded.definition_id,
      inputs = excluded.inputs,
      instrument = excluded.instrument,
      period = excluded.period,
      adjust = excluded.adjust,
      message = excluded.message,
      channels = excluded.channels,
      enabled = excluded.enabled,
      frequency = excluded.frequency,
      completed_at = excluded.completed_at,
      cooldown_ms = excluded.cooldown_ms,
      expires_at = excluded.expires_at,
      created_at = excluded.created_at
  `)
  const deleteRule = database.prepare('DELETE FROM alert_rules WHERE id = ?')

  const listTriggers = database.prepare('SELECT * FROM alert_triggers ORDER BY id DESC LIMIT ?')
  const insertTrigger = database.prepare(`
    INSERT INTO alert_triggers (rule_id, triggered_at, bar_time, ticker, period, price, message)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `)
  const pruneTriggers = database.prepare(
    'DELETE FROM alert_triggers WHERE id NOT IN (SELECT id FROM alert_triggers ORDER BY id DESC LIMIT ?)',
  )
  const deleteAllTriggers = database.prepare('DELETE FROM alert_triggers')
  const deleteRuleTriggers = database.prepare('DELETE FROM alert_triggers WHERE rule_id = ?')

  let disposed = false

  function requireActive(): void {
    if (disposed) throw new Error('Alert store is disposed')
  }

  /** 写事务：失败时回滚，不留下半批记录。 */
  function write<R>(run: () => R): R {
    database.exec('BEGIN')
    try {
      const result = run()
      database.exec('COMMIT')
      return result
    } catch (error) {
      database.exec('ROLLBACK')
      throw error
    }
  }

  function currentTriggers(): readonly AlertTrigger[] {
    return listTriggers.all(options.maxLogs).map(decodeTrigger)
  }

  /** 在调用方的事务内写入规则快照。 */
  function writeRule(rule: AlertRule): void {
    putRule.run(
      rule.id,
      rule.name,
      rule.editorKind,
      rule.definitionId,
      JSON.stringify(rule.inputs),
      JSON.stringify(rule.instrument),
      rule.period,
      rule.adjust,
      rule.message,
      JSON.stringify(rule.channels),
      rule.enabled ? 1 : 0,
      rule.frequency ?? null,
      rule.completedAt ?? null,
      rule.cooldownMs ?? null,
      rule.expiresAt ?? null,
      rule.createdAt,
    )
  }

  const rules: AlertRuleRepository = {
    async list() {
      requireActive()
      return listRules.all().map(decodeRule)
    },
    async put(rule) {
      requireActive()
      writeRule(rule)
    },
    async remove(id: AlertRuleId) {
      requireActive()
      deleteRule.run(id)
    },
  }

  const triggers: AlertTriggerRepository = {
    async list() {
      requireActive()
      return currentTriggers()
    },
    async append(draft: AlertTriggerDraft, completed?: AlertRule): Promise<AlertTriggerWindow> {
      requireActive()
      return write(() => {
        insertTrigger.run(
          draft.ruleId,
          draft.triggeredAt,
          draft.barTime,
          draft.ticker,
          draft.period,
          draft.price,
          draft.message,
        )
        pruneTriggers.run(options.maxLogs)
        const window = currentTriggers()
        const trigger = window[0]
        if (trigger === undefined) throw new Error('Alert trigger append produced no record')
        if (completed) writeRule(completed)
        return { trigger, triggers: window }
      })
    },
    async clear(ruleId?: AlertRuleId) {
      requireActive()
      return write(() => {
        if (ruleId === undefined) deleteAllTriggers.run()
        else deleteRuleTriggers.run(ruleId)
        return currentTriggers()
      })
    },
  }

  return {
    rules,
    triggers,
    async dispose() {
      if (disposed) return
      disposed = true
      database.close()
    },
  }
}
