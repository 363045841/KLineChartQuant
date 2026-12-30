# Script VM 运行时源码的编写与生成

QuickJS 只执行源码文本，VM 内的运行时（行情序列、库协议、状态、请求、绘图、`ta` 等）以构建期生成的字符串注入。

## 编写规则

- 运行时源码位于 `packages/script/src/quickjs/runtime/`（`library.ts`、`series.ts`、`state.ts`、`request.ts`、`time.ts`、`rolling.ts`、`indicator.ts`、`drawing.ts`、`ta.ts`、`pivot.ts` 等）与 `packages/script/scripts/libraries/volume-profile.ts`，以真正的 TypeScript 编写。
- 这些文件一律不写 `import`/`export`：模块语法会生成残留的模块标记，VM 逐段求值会直接报错；全局脚本输出是纯语句，顶层 `const`/`function` 进入共享词法环境，后续文件可见。
- 宿主注入的内建桥函数由 `runtime/vm.d.ts` 声明，内部运行时声明在 `runtime/runtime-internals.d.ts`；契约类型（`Series`、`TechnicalAnalysisLibrary`、`ScriptIndicatorDeclaration` 等）用内联 `import('...')` 指向唯一来源，不复制结构。
- `tsc -p tsconfig.runtime.json` 按全局脚本检查这一层；`src/quickjs/runtime` 被宿主 `tsconfig.json` 与 `tsconfig.build.json` 排除，不进入宿主编译器产物。

## 生成

- `packages/script/scripts/generate-runtime-sources.mjs` 用 TypeScript `transpileModule` 去类型，按固定顺序把每个运行时文件序列化为 `src/quickjs/generated/runtime.ts` 中的字符串常量（导出名由 manifest 决定，如 `LIBRARY_PRELUDE`、`SCRIPT_PRELUDE`、`ROLLING_PRELUDE`、`TA_LIBRARY_SOURCE`、`VP_LIBRARY_SOURCE`）。输出残留 `import`/`export` 或有编译诊断时构建失败。
- 同一生成器把 `packages/script/scripts/*.ts` 内置指标源码序列化为 `src/quickjs/generated/builtinScripts.ts` 的 `builtinScriptSources`；运行时目录与内置脚本文本目录分别是这两类清单的唯一来源，不手工维护第二份指标列表。
- `packages/script/scripts/generate-editor-resources.mjs` 从 `editor/globals.d.ts.txt`、执行契约与 `plot-contracts` 生成 `src/editor/resources.ts`（编辑器与文档共用的类型资源）。
- 生成目录文件（`src/quickjs/generated/**`、`src/editor/resources.ts` 中标注自动生成的文件）禁止手改。单测/构建可重复执行生成器；`generate-editor-resources` 支持 check 模式。

## 构建顺序

`packages/script/package.json` 的 `build`：

1. `node scripts/generate-script-enums.mjs`
2. `tsc -p tsconfig.runtime.json`（运行时全局脚本类型检查）
3. `node scripts/generate-runtime-sources.mjs`（运行时与内置源码字符串）
4. `node scripts/generate-editor-resources.mjs`（编辑器/语言服务类型资源）
5. `tsc -p tsconfig.build.json`
6. `node scripts/build-worker.mjs`

## 契约绑定

`ta` 的实现通过 `satisfies TechnicalAnalysisLibrary` 与公开契约绑定；声明与实现签名不一致在编译期失败。`readDefinition` 要求声明包含 `inputs` 与当前 `version: 2`，缺失或非法字段作为 `compile` 错误拒绝，不在运行时补默认结构。
