# klinechart-server

Node 宿主复用浏览器的行情、定义、脚本执行、计算和警报模块。进程拥有一份运行时，使用 Node EventSource、`worker_threads`、脚本目录和 `node:sqlite`。

## 构建与启动

要求 Node 26。

```bash
pnpm --filter @363045841yyt/klinechart-server... build
node apps/server/dist/main.js --port=8787 --db=./data/state.db --scripts=./data/node-scripts --script-base=./data/base-scripts --workers=4 --sources=gotdx,binance --max-logs=1000
```

`--port`、`--db`、`--scripts`、`--workers`、`--sources`、`--max-logs` 必填；`--script-base` 可选。数据库的父目录需提前创建。`--workers` 是执行线程数，另有一条编译线程。`--sources` 只启用指定的内置数据源。`--max-logs` 是触发记录的全局滚动窗口，写满后丢弃最旧记录。

## 脚本目录

脚本只有两个来源，两个目录都只读取，不写回；不读取 `workspace.json`，也不复制文件：

- `--script-base`：基础目录；目录不存在会直接阻止启动。
- `--scripts`：Node 自己的目录；目录不存在时按空目录处理。

启动时递归读取两个目录下的 `.ts`，合并成一份工作区后交给 `ScriptService` 编译注册。脚本身份由相对路径决定（`script:base/<path>`、`script:scripts/<path>`）；`defineIndicator` / `defineAlert` 的名称（含展示名）在全部脚本与内置脚本之间必须唯一，重复会中止启动并列出冲突文件。新增脚本放进 `--scripts` 后重启即可生效；运行期写入尚未开放。

基础目录用于放置自建共享脚本，不要指向 `packages/script/scripts`：内置脚本已经随构建打包注册，目录里再出现同名脚本会直接中止启动。

## 接口

服务监听 `127.0.0.1`，只提供读取与计算，不接收写入。

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/health` | 运行时长与各数据源启用状态 |
| GET | `/rules` | 警报规则快照 |
| GET | `/triggers` | 触发记录快照（全局上限由 `--max-logs` 决定） |
| GET | `/instruments?keyword=&source=&limit=` | 品种目录搜索；`source` 可省略 |
| GET | `/bars?source=&symbol=&period=&adjust=&limit=&before=` | K 线分页；`before` 为排他时间戳游标 |
| GET | `/indicators` | 指标目录：`id`、显示名、分类与输入声明 |
| POST | `/indicators/series` | 用共享运行时计算一次指标序列 |

`/bars` 与 `/indicators/series` 的品种寻址一致：`source` + `symbol` 必填，`instrumentId`、`exchange` 与 `instrumentType` 可选；多命中返回 409 与候选列表，用候选的 `id` 作为 `instrumentId` 重试即可消歧。`aggregation` 固定为 `original`。

`POST /indicators/series` 请求体：

```json
{
  "source": "gotdx",
  "symbol": "600519",
  "period": "daily",
  "adjust": "none",
  "definition": "script:base/my-macd",
  "inputs": { "fast": 12 },
  "bars": 500,
  "limit": 200
}
```

响应包含实际使用的品种、周期、时区、数据修订号，以及 `view.series.columns / rows`、`view.objects`、`view.hlines`；被 `limit` 截断时带 `view.truncated`。错误响应统一为 `{ error, message, details? }`；核心错误码映射为 400 / 404 / 409 / 422 / 502，未知错误为 500。

## 接口文档

[`openapi.yaml`](./openapi.yaml) 是完整的 OpenAPI 3.0 描述，可直接粘贴到 Swagger Editor，或用 VS Code 的 OpenAPI/Swagger 插件预览：

```bash
pnpm dlx @redocly/cli preview-docs apps/server/openapi.yaml
```

## 验收

```bash
pnpm --filter @363045841yyt/klinechart-server test:node
```

验收从构建产物加载服务与实际 Worker，检查 Node 模块边界，并验证目录脚本恢复、品种搜索、K 线分页、指标计算、重复脚本名拒绝、SSE 实时帧触发与 SQLite 恢复。
