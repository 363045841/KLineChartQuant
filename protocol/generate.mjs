/**
 * V2 公共契约生成器：Schema 是唯一事实来源，TS / Go / Python 契约只生成、不手改。
 *
 * - 默认生成主仓 TypeScript 契约（核心协议 + 期权扩展）并校验 examples；
 * - --go-out 生成 Go 协议类型（核心协议），--py-out 生成 Python Pydantic v2 模型（核心协议）；
 * - --check 只校验、不写文件，任何生成物或 examples 有 diff 即失败。
 */
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import Ajv2020 from 'ajv/dist/2020.js'
import { compile } from 'json-schema-to-typescript'

const here = dirname(fileURLToPath(import.meta.url))
const repoRoot = resolve(here, '..')
const coreSchemaPath = join(here, 'v2', 'protocol.schema.json')
const optionsSchemaPath = join(here, 'v2', 'extensions', 'options.schema.json')
const optionsTsPath = join(repoRoot, 'packages', 'plot-contracts', 'src', 'generated', 'options.ts')
const coreTsPath = join(
  repoRoot,
  'packages',
  'core',
  'src',
  'data',
  'provider',
  'protocol',
  'generated.ts',
)

const GO_JSONSCHEMA_VERSION = 'v0.24.1'
const DATAMODEL_CODE_GENERATOR_VERSION = '0.112.0'

const args = process.argv.slice(2)
const check = args.includes('--check')
const goOut = valueOf('--go-out')
const pyOut = valueOf('--py-out')
const goPackage = valueOf('--go-package') ?? 'protocol'

/** 读取一个命名参数的字符串值。 */
function valueOf(flag) {
  const index = args.indexOf(flag)
  return index === -1 ? null : (args[index + 1] ?? null)
}

/** 读取 JSON 文件。 */
function readJson(path) {
  return JSON.parse(readFileSync(path, 'utf8'))
}

/** 生成 TS 类型，banner 说明来源并禁止手改。 */
async function generateTypeScript(schemaPath, title) {
  const schema = readJson(schemaPath)
  // json-schema-to-typescript 只导出被引用的 $defs；这里用根对象把所有定义收敛成可导出的命名类型。
  const definitions = schema.$defs ?? {}
  const root = {
    $schema: schema.$schema,
    $id: schema.$id,
    title,
    type: 'object',
    additionalProperties: false,
    required: Object.keys(definitions),
    properties: Object.fromEntries(
      Object.keys(definitions).map((name) => [name, { $ref: `#/$defs/${name}` }]),
    ),
    $defs: definitions,
  }
  return compile(root, title, {
    bannerComment: `/**\n * 由 ${schemaPath.replace(repoRoot, '').replaceAll('\\', '/')} 生成，禁止手改。\n * 重新生成：pnpm protocol:generate\n */`,
    additionalProperties: false,
    enableConstEnums: false,
    unknownAny: false,
    style: {
      singleQuote: true,
      semi: false,
      tabWidth: 2,
      printWidth: 100,
      bracketSpacing: true,
    },
  })
}

/** 生成 Go 契约到临时目录，返回文件内容。 */
function generateGo() {
  const tempDir = mkdtempSync(join(tmpdir(), 'kcq-go-contract-'))
  try {
    const output = join(tempDir, 'protocol.gen.go')
    const result = spawnSync(
      'go',
      [
        'run',
        `github.com/atombender/go-jsonschema@${GO_JSONSCHEMA_VERSION}`,
        '-p',
        goPackage,
        '-o',
        output,
        'protocol/v2/protocol.schema.json',
      ],
      { stdio: 'inherit', cwd: repoRoot },
    )
    if (result.status !== 0) {
      console.error('Go 生成失败，需要 go 与 github.com/atombender/go-jsonschema')
      process.exit(result.status ?? 1)
    }
    return readFileSync(output, 'utf8')
  } finally {
    rmSync(tempDir, { recursive: true, force: true })
  }
}

/** 生成 Python 契约到临时目录，返回文件内容。 */
function generatePython() {
  const tempDir = mkdtempSync(join(tmpdir(), 'kcq-py-contract-'))
  try {
    const output = join(tempDir, 'protocol_models.py')
    const result = spawnSync(
      'uv',
      [
        'tool',
        'run',
        `datamodel-code-generator==${DATAMODEL_CODE_GENERATOR_VERSION}`,
        '--input',
        coreSchemaPath,
        '--output',
        output,
        '--input-file-type',
        'jsonschema',
        '--output-model-type',
        'pydantic_v2.BaseModel',
        '--use-standard-collections',
        '--disable-timestamp',
      ],
      { stdio: 'inherit' },
    )
    if (result.status !== 0) {
      console.error(
        'Python 生成失败，需要 uv 与 datamodel-code-generator@' +
          DATAMODEL_CODE_GENERATOR_VERSION,
      )
      process.exit(result.status ?? 1)
    }
    return readFileSync(output, 'utf8')
  } finally {
    rmSync(tempDir, { recursive: true, force: true })
  }
}

/** 用 Ajv 2020 校验 examples；只校验 data，字符串与 envelope 由调用方保证。 */
function validateExamples() {
  const ajv = new Ajv2020({ allErrors: true, strict: false, allowUnionTypes: true })
  const core = readJson(coreSchemaPath)
  const options = readJson(optionsSchemaPath)
  ajv.addSchema(core)
  ajv.addSchema(options)

  // 核心 examples 覆盖所有 API DTO；期权样例由 options schema 校验。
  const optionCases = [
    ['v2/examples/options/probe.json', 'OptionProbeData'],
    ['v2/examples/options/resolve.json', 'OptionResolveData'],
    ['v2/examples/options/chain.json', 'OptionChainData'],
    ['v2/examples/options/metrics.json', 'OptionMetricsData'],
    ['v2/examples/options/iv-history.json', 'OptionIvHistoryData'],
  ]

  const coreCases = [
    ['v2/examples/probe.json', 'ProbeData'],
    ['v2/examples/bars.json', 'BarsData'],
    ['v2/examples/instrument.json', 'InstrumentDescriptor'],
    ['v2/examples/instrument-search.json', 'InstrumentSearchData'],
    ['v2/examples/trading-calendar.json', 'TradingCalendarData'],
    ['v2/examples/timeshare.json', 'TimeShareData'],
    ['v2/examples/timeshare-range.json', 'TimeShareRangeData'],
    ['v2/examples/footprint.json', 'FootprintData'],
    ['v2/examples/error.json', 'ErrorEnvelope'],
  ]

  let failures = 0
  const validateCase = (schema, schemaId, examplePath, definition) => {
    const validate = ajv.getSchema(`${schemaId}#/$defs/${definition}`)
    if (!validate) throw new Error(`Ajv 找不到 ${definition} 的定义`)
    const example = readJson(join(here, examplePath))
    const payload = example.data ?? example
    if (!validate(payload)) {
      failures += 1
      console.error(`✗ ${examplePath} / ${definition}`)
      for (const error of validate.errors ?? []) {
        console.error(`  ${error.instancePath || '/'} ${error.message ?? ''}`)
      }
    }
  }

  for (const [examplePath, definition] of coreCases) {
    validateCase(core, core.$id, examplePath, definition)
  }
  for (const [examplePath, definition] of optionCases) {
    validateCase(options, options.$id, examplePath, definition)
  }
  for (const [framePath, definition] of [
    ['v2/examples/stream/hello.json', 'HelloFrame'],
    ['v2/examples/stream/snapshot.json', 'SnapshotFrame'],
    ['v2/examples/stream/bar.json', 'BarFrame'],
    ['v2/examples/stream/quote.json', 'QuoteFrame'],
    ['v2/examples/stream/status.json', 'StatusFrame'],
    ['v2/examples/stream/ping.json', 'PingFrame'],
    ['v2/examples/stream/error.json', 'ErrorFrame'],
  ]) {
    const validate = ajv.getSchema(`${core.$id}#/$defs/${definition}`)
    if (!validate) throw new Error(`Ajv 找不到 ${definition} 的定义`)
    const example = readJson(join(here, framePath))
    if (!validate(example)) {
      failures += 1
      console.error(`✗ ${framePath} / ${definition}`)
      for (const error of validate.errors ?? []) {
        console.error(`  ${error.instancePath || '/'} ${error.message ?? ''}`)
      }
    }
  }
  if (failures > 0) process.exit(1)
  console.log('✓ examples 通过 schema 校验')
}

/** 写出或校验生成物是否与仓库中版本一致。 */
function writeOrCheck(path, content) {
  const current = existsSync(path) ? readFileSync(path, 'utf8') : null
  if (check) {
    if (current !== content) {
      console.error(`✗ 生成物有 diff：${path}`)
      console.error('  运行 pnpm protocol:generate 后提交')
      process.exit(1)
    }
    return
  }
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, content)
}

const coreTs = await generateTypeScript(coreSchemaPath, 'KCQ Market Data Protocol v2')
writeOrCheck(coreTsPath, coreTs)

const optionsTs = await generateTypeScript(optionsSchemaPath, 'KCQ Option Data Extension v2')
writeOrCheck(optionsTsPath, optionsTs)

validateExamples()

if (goOut) {
  writeOrCheck(join(resolve(goOut), 'protocol.gen.go'), generateGo())
}
if (pyOut) {
  writeOrCheck(join(resolve(pyOut), 'protocol_models.py'), generatePython())
}

console.log(
  check
    ? '✓ 契约生成物无 diff'
    : `✓ 已生成 ${coreTsPath.replace(repoRoot, '')} 与 ${optionsTsPath.replace(repoRoot, '')}`,
)
