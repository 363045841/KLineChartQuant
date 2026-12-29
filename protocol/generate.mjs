/**
 * V2 公共契约生成器：Schema 是唯一事实来源，TS / Go / Python 契约只生成、不手改。
 *
 * - 默认生成主仓 TypeScript 契约与 Go / Python 契约包（核心协议 + 控制面）并校验 examples；
 * - --go-out / --py-out 可覆盖契约包输出目录，供测试或特殊构建使用；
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
const connectorSchemaPath = join(here, 'v2', 'connector.schema.json')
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
const connectorTsPath = join(
  repoRoot,
  'packages',
  'core',
  'src',
  'data',
  'connector',
  'generated.ts',
)

/** 生成 CLI 参数的固定版本工具契约。 */
const GO_JSONSCHEMA_VERSION = 'v0.24.1'
const DATAMODEL_CODE_GENERATOR_VERSION = '0.112.0'

const args = process.argv.slice(2)
const check = args.includes('--check')
const goOut = valueOf('--go-out') ?? join(here, 'generated', 'go')
const pyOut = valueOf('--py-out') ?? join(here, 'generated', 'python', 'kcq_protocol')
const goPackage = valueOf('--go-package') ?? 'protocol'
const withConnector = !args.includes('--without-connector')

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

/**
 * 从 Schema 生成运行时类型守卫，供 HTTP/SSE 边界直接校验 wire 数据。
 * 规则完全由 JSON Schema 推导，避免消费端手写第二份校验逻辑。
 */
function generateValidators(schema, schemaLabel) {
  const definitions = schema.$defs ?? {}
  const patterns = new Map()
  const patternOf = (source) => {
    let name = patterns.get(source)
    if (name === undefined) {
      name = `PATTERN_${patterns.size}`
      patterns.set(source, name)
    }
    return name
  }
  const literal = (value) => (value === null ? 'null' : JSON.stringify(value))
  const defNameOfRef = (ref) => {
    const prefix = '#/$defs/'
    if (typeof ref !== 'string' || !ref.startsWith(prefix)) {
      throw new Error(`不支持的 $ref：${String(ref)}`)
    }
    const name = ref.slice(prefix.length)
    if (!(name in definitions)) throw new Error(`未知的定义引用：${ref}`)
    return name
  }
  const objectKeysCheck = (keys, value) => {
    if (keys.length === 0) return `Object.keys(${value}).length === 0`
    return `Object.keys(${value}).every((key) => ${keys.map((key) => `key === ${literal(key)}`).join(' || ')})`
  }
  const numberChecks = (node, value) => {
    const checks = [`typeof ${value} === 'number'`, `Number.isFinite(${value})`]
    if (node.type === 'integer') checks.push(`Number.isInteger(${value})`)
    if (node.minimum !== undefined) checks.push(`${value} >= ${node.minimum}`)
    if (node.maximum !== undefined) checks.push(`${value} <= ${node.maximum}`)
    if (node.exclusiveMinimum !== undefined) checks.push(`${value} > ${node.exclusiveMinimum}`)
    return checks.join(' && ')
  }
  const compile = (node, value) => {
    if (
      node.$ref === undefined &&
      node.const === undefined &&
      node.enum === undefined &&
      node.oneOf === undefined &&
      node.type === undefined &&
      node.properties === undefined &&
      node.additionalProperties === undefined
    )
      return 'true'
    if (node.$ref !== undefined) return `is${defNameOfRef(node.$ref)}(${value})`
    if (node.const !== undefined) return `${value} === ${literal(node.const)}`
    if (node.enum !== undefined) {
      return node.enum.map((item) => `${value} === ${literal(item)}`).join(' || ')
    }
    if (node.oneOf !== undefined) {
      const branches = node.oneOf.map((branch) => `(${compile(branch, value)} ? 1 : 0)`)
      return `(${branches.join(' + ')} === 1)`
    }
    if (node.type === undefined) {
      if (node.properties !== undefined || node.additionalProperties !== undefined) {
        throw new Error('嵌套对象 Schema 需要定义为 $defs 引用')
      }
      throw new Error(`Schema 节点缺少 type/enum/const/oneOf：${JSON.stringify(node)}`)
    }
    const types = Array.isArray(node.type) ? node.type : [node.type]
    const alternatives = types.map((type) => {
      switch (type) {
        case 'string': {
          const checks = [`typeof ${value} === 'string'`]
          if (node.minLength !== undefined) checks.push(`${value}.length >= ${node.minLength}`)
          if (node.pattern !== undefined) checks.push(`${patternOf(node.pattern)}.test(${value})`)
          return `(${checks.join(' && ')})`
        }
        case 'number':
        case 'integer':
          return `(${numberChecks({ ...node, type }, value)})`
        case 'boolean':
          return `typeof ${value} === 'boolean'`
        case 'null':
          return `${value} === null`
        case 'object': {
          if (node.properties !== undefined) {
            throw new Error('嵌套对象 Schema 需要定义为 $defs 引用')
          }
          const checks = [`isRecord(${value})`]
          if (node.additionalProperties === false) {
            checks.push(objectKeysCheck([], value))
          } else if (
            node.additionalProperties !== undefined &&
            typeof node.additionalProperties === 'object'
          ) {
            checks.push(
              `Object.values(${value}).every((item) => ${compile(node.additionalProperties, 'item')})`,
            )
          }
          return `(${checks.join(' && ')})`
        }
        case 'array': {
          const checks = [`Array.isArray(${value})`]
          if (node.minItems !== undefined) checks.push(`${value}.length >= ${node.minItems}`)
          if (node.uniqueItems) checks.push(`new Set(${value}).size === ${value}.length`)
          if (node.items !== undefined) {
            checks.push(`${value}.every((item) => ${compile(node.items, 'item')})`)
          }
          return `(${checks.join(' && ')})`
        }
        default:
          throw new Error(`不支持的 JSON Schema type：${String(type)}`)
      }
    })
    return alternatives.length === 1 ? alternatives[0] : `(${alternatives.join(' || ')})`
  }

  const blocks = [
    `/** 运行时类型守卫由 ${schemaLabel} 生成，禁止手改。 */`,
    'function isRecord(value: unknown): value is Record<string, unknown> {',
    "  return typeof value === 'object' && value !== null && !Array.isArray(value)",
    '}',
    '',
  ]
  for (const name of Object.keys(definitions)) {
    const node = definitions[name]
    const lines = [`export function is${name}(value: unknown): value is ${name} {`]
    const isObjectDefinition =
      node.type === 'object' ||
      node.properties !== undefined ||
      (node.additionalProperties !== undefined && node.$ref === undefined)
    if (isObjectDefinition) {
      lines.push('  if (!isRecord(value)) return false')
      if (node.additionalProperties === false) {
        lines.push(`  if (!${objectKeysCheck(Object.keys(node.properties ?? {}), 'value')}) return false`)
      } else if (
        node.additionalProperties !== undefined &&
        typeof node.additionalProperties === 'object'
      ) {
        lines.push(
          `  if (!Object.values(value).every((item) => ${compile(node.additionalProperties, 'item')})) return false`,
        )
      }
      const required = new Set(node.required ?? [])
      for (const key of required) {
        lines.push(`  if (!Object.hasOwn(value, ${literal(key)})) return false`)
      }
      for (const [key, propertySchema] of Object.entries(node.properties ?? {})) {
        const expression = `value[${literal(key)}]`
        const check = compile(propertySchema, expression)
        if (check === 'true') continue
        if (required.has(key)) {
          lines.push(`  if (!(${check})) return false`)
        } else {
          lines.push(`  if (${expression} !== undefined && !(${check})) return false`)
        }
      }
      lines.push('  return true')
    } else {
      lines.push(`  return ${compile(node, 'value')}`)
    }
    lines.push('}')
    blocks.push(lines.join('\n'))
  }
  if (patterns.size > 0) {
    const declarations = [...patterns.entries()].map(
      ([source, name]) => `const ${name} = new RegExp(${literal(source)})`,
    )
    blocks.splice(5, 0, declarations.join('\n'))
  }
  return blocks.join('\n\n')
}

/** 生成 Go 契约到临时目录，返回文件内容。 */
function generateGoFile(schemaPath, outputName) {
  const tempDir = mkdtempSync(join(tmpdir(), 'kcq-go-contract-'))
  try {
    const output = join(tempDir, outputName)
    const result = spawnSync(
      'go',
      [
        'run',
        `github.com/atombender/go-jsonschema@${GO_JSONSCHEMA_VERSION}`,
        '-p',
        goPackage,
        '-o',
        output,
        schemaPath,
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
function generatePythonFile(schemaPath, outputName) {
  const tempDir = mkdtempSync(join(tmpdir(), 'kcq-py-contract-'))
  try {
    const output = join(tempDir, outputName)
    const result = spawnSync(
      'uv',
      [
        'tool',
        'run',
        `datamodel-code-generator==${DATAMODEL_CODE_GENERATOR_VERSION}`,
        '--input',
        schemaPath,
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
  const connector = readJson(connectorSchemaPath)
  ajv.addSchema(core)
  ajv.addSchema(options)
  ajv.addSchema(connector)

  // 核心 examples 覆盖所有 API DTO；期权样例由 options schema 校验。
  const optionCases = [
    ['v2/examples/options/probe.json', 'OptionProbeData'],
    ['v2/examples/options/resolve.json', 'OptionResolveData'],
    ['v2/examples/options/chain.json', 'OptionChainData'],
    ['v2/examples/options/metrics.json', 'OptionMetricsData'],
    ['v2/examples/options/iv-history.json', 'OptionIvHistoryData'],
  ]

  const connectorCases = [
    ['v2/examples/connector/network-direct.json', 'ConnectorNetworkConfig'],
    ['v2/examples/connector/network-manual.json', 'ConnectorNetworkConfig'],
    ['v2/examples/connector/network-test-ok.json', 'ConnectorNetworkTestResult'],
    ['v2/examples/connector/network-test-failed.json', 'ConnectorNetworkTestResult'],
  ]

  const coreCases = [
    ['v2/examples/probe.json', 'ProbeData'],
    ['v2/examples/bars.json', 'BarsData'],
    ['v2/examples/instrument.json', 'InstrumentDescriptor'],
    ['v2/examples/instrument-search.json', 'InstrumentSearchData'],
    ['v2/examples/trading-calendar.json', 'TradingCalendarData'],
    ['v2/examples/timeshare.json', 'TimeShareSeries'],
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
  for (const [examplePath, definition] of connectorCases) {
    validateCase(connector, connector.$id, examplePath, definition)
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

const coreSchema = readJson(coreSchemaPath)
const optionsSchema = readJson(optionsSchemaPath)
const connectorSchema = readJson(connectorSchemaPath)
const coreTs = await generateTypeScript(coreSchemaPath, 'KCQ Market Data Protocol v2')
const optionsTs = await generateTypeScript(optionsSchemaPath, 'KCQ Option Data Extension v2')
const connectorTs = await generateTypeScript(connectorSchemaPath, 'KCQ Connector Control Plane v2')
writeOrCheck(
  coreTsPath,
  `${coreTs}\n${generateValidators(coreSchema, 'protocol/v2/protocol.schema.json')}`,
)
writeOrCheck(
  optionsTsPath,
  `${optionsTs}\n${generateValidators(optionsSchema, 'protocol/v2/extensions/options.schema.json')}`,
)
writeOrCheck(
  connectorTsPath,
  `${connectorTs}\n${generateValidators(connectorSchema, 'protocol/v2/connector.schema.json')}`,
)

validateExamples()

if (goOut) {
  writeOrCheck(
    join(resolve(goOut), 'protocol.gen.go'),
    generateGoFile('protocol/v2/protocol.schema.json', 'protocol.gen.go'),
  )
  if (withConnector) {
    writeOrCheck(
      join(resolve(goOut), 'connector.gen.go'),
      generateGoFile('protocol/v2/connector.schema.json', 'connector.gen.go'),
    )
  }
}
if (pyOut) {
  writeOrCheck(
    join(resolve(pyOut), 'protocol_models.py'),
    generatePythonFile(coreSchemaPath, 'protocol_models.py'),
  )
  if (withConnector) {
    writeOrCheck(
      join(resolve(pyOut), 'connector_models.py'),
      generatePythonFile(connectorSchemaPath, 'connector_models.py'),
    )
  }
}

console.log(
  check
    ? '✓ 契约生成物无 diff'
    : `✓ 已生成 ${coreTsPath.replace(repoRoot, '')}、${optionsTsPath.replace(repoRoot, '')} 与 ${connectorTsPath.replace(repoRoot, '')}`,
)
