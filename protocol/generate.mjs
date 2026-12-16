/**
 * V2 契约生成器：Schema 是唯一来源，TS/Go/Python 只生成、不手改。
 *
 * - 默认生成 TS 到期权契约的生成目录，并校验 examples；
 * - --check 只校验、不写文件，生成物有 diff 即失败；
 * - --go-out / --py-out 调标准生成器，供 Connector 仓使用。
 */
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import Ajv2020 from 'ajv/dist/2020.js'
import { compile } from 'json-schema-to-typescript'

const here = dirname(fileURLToPath(import.meta.url))
const repoRoot = resolve(here, '..')
const coreSchemaPath = join(here, 'v2', 'protocol.schema.json')
const optionsSchemaPath = join(here, 'v2', 'extensions', 'options.schema.json')
const optionsTsPath = join(repoRoot, 'packages', 'plot-contracts', 'src', 'generated', 'options.ts')

const args = process.argv.slice(2)
const check = args.includes('--check')
const goOut = valueOf('--go-out')
const pyOut = valueOf('--py-out')

/** 读取一个命令行参数的值。 */
function valueOf(flag) {
  const index = args.indexOf(flag)
  return index === -1 ? null : args[index + 1] ?? null
}

/** 读 JSON 文件。 */
function readJson(path) {
  return JSON.parse(readFileSync(path, 'utf8'))
}

/** 生成 TS；banner 说明来源与禁止手改。 */
async function generateTypeScript(schemaPath, title) {
  const schema = readJson(schemaPath)
  // json-schema-to-typescript 只导出被引用的 $defs；用根对象把所有定义挂上，
  // 生成出来的每个定义才是独立的顶层 export，而不是被内联掉。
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

/** 用 Ajv 2020 校验 examples；只校验 data，信封由核心协议负责。 */
function validateExamples() {
  const ajv = new Ajv2020({ allErrors: true, strict: false, allowUnionTypes: true })
  const core = readJson(coreSchemaPath)
  const options = readJson(optionsSchemaPath)
  ajv.addSchema(core)
  ajv.addSchema(options)

  const cases = [
    [coreSchemaPath, 'v2/examples/probe.json', 'ProbeData'],
    [coreSchemaPath, 'v2/examples/bars.json', 'BarsData'],
    [coreSchemaPath, 'v2/examples/instrument.json', 'InstrumentDescriptor'],
    [optionsSchemaPath, 'v2/examples/options/probe.json', 'OptionProbeData'],
    [optionsSchemaPath, 'v2/examples/options/resolve.json', 'OptionResolveData'],
    [optionsSchemaPath, 'v2/examples/options/chain.json', 'OptionChainData'],
    [optionsSchemaPath, 'v2/examples/options/metrics.json', 'OptionMetricsData'],
    [optionsSchemaPath, 'v2/examples/options/iv-history.json', 'OptionIvHistoryData'],
  ]

  let failures = 0
  for (const [schemaPath, examplePath, definition] of cases) {
    const schema = schemaPath === coreSchemaPath ? core : options
    const validate = ajv.getSchema(`${schema.$id}#/$defs/${definition}`)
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
  if (failures > 0) process.exit(1)
  console.log(`✓ ${cases.length} 个 examples 通过 schema 校验`)
}

/** 生成 TS 并检查是否与磁盘一致。 */
async function writeOrCheck(path, content) {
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

/** 调 Go 生成器；工具缺失时明确失败，不偷偷跳过。 */
function generateGo() {
  if (!goOut) return
  mkdirSync(goOut, { recursive: true })
  const result = spawnSync(
    'go',
    [
      'run',
      'github.com/omissis/go-jsonschema@latest',
      '-p',
      'protocol',
      '-o',
      join(goOut, 'protocol.gen.go'),
      coreSchemaPath,
      optionsSchemaPath,
    ],
    { stdio: 'inherit' },
  )
  if (result.status !== 0) {
    console.error('Go 生成失败：需要 go 工具链与 github.com/omissis/go-jsonschema')
    process.exit(result.status ?? 1)
  }
}

/** 调 Python 生成器；工具缺失时明确失败，不偷偷跳过。 */
function generatePython() {
  if (!pyOut) return
  mkdirSync(pyOut, { recursive: true })
  const runs = [
    [coreSchemaPath, join(pyOut, 'protocol_models.py')],
    [optionsSchemaPath, join(pyOut, 'option_models.py')],
  ]
  for (const [input, output] of runs) {
    const result = spawnSync(
      'datamodel-codegen',
      [
        '--input',
        input,
        '--output',
        output,
        '--output-model-type',
        'pydantic_v2.BaseModel',
        '--use-standard-collections',
      ],
      { stdio: 'inherit' },
    )
    if (result.status !== 0) {
      console.error('Python 生成失败：需要 datamodel-code-generator（pip install datamodel-code-generator）')
      process.exit(result.status ?? 1)
    }
  }
}

const optionsTs = await generateTypeScript(optionsSchemaPath, 'KCQ Option Data Extension v2')
await writeOrCheck(optionsTsPath, optionsTs)
validateExamples()
generateGo()
generatePython()
console.log(check ? '✓ 契约生成物无 diff' : `✓ 已生成 ${optionsTsPath.replace(repoRoot, '')}`)
