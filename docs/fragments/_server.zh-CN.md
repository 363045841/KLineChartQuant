## 🖥️ Node 无头宿主

同一套运行时可以在 Node 里不依赖浏览器直接运行：行情、指标定义、计算、警报与脚本。`apps/server` 持有一份 `MarketRuntime`，对外提供只读 HTTP 接口，不创建任何图表或渲染器。

```bash
pnpm --filter @363045841yyt/klinechart-server... build

node apps/server/dist/main.js \
  --port=8787 \
  --db=./data/state.db \
  --scripts=./data/node-scripts \
  --script-base=./data/base-scripts \
  --workers=4 \
  --sources=binance \
  --max-logs=1000
```

`--scripts` 与可选的 `--script-base` 只在启动时读取一次；目录里的每个 `.ts` 都通过同一个 `ScriptService` 编译，并注册到共享定义仓库。脚本名（包括内置脚本）重复会直接中止启动，不会静默覆盖。`--sources` 只启用需要的数据源，对应连接器需要提前运行。

只读接口：`GET /health`、`/rules`、`/triggers`、`/instruments`、`/bars`、`/indicators`，以及用于在共享运行时上计算一次指标序列的 `POST /indicators/series`。

全部启动参数与脚本目录规则见 [apps/server/README.md]({{root}}apps/server/README.md)，请求与响应结构由 `apps/server/src/http/server.ts` 与 `apps/server/src/http/handlers.ts` 中的类型定义约束。
