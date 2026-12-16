## 🖥️ Headless Node Host

The same runtime runs in Node without a browser: market data, indicator definitions, calculation, alerts and scripts. `apps/server` owns one `MarketRuntime` and exposes read-only HTTP endpoints; it creates no chart or renderer.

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

`--scripts` and the optional `--script-base` are read once at startup; every `.ts` file is compiled through the same `ScriptService` and registered in the shared definition registry. Duplicate script names — including built-ins — abort startup instead of silently replacing a definition. Use `--sources` to enable the connectors you need; each connector must already be running.

Read-only endpoints: `GET /health`, `/rules`, `/triggers`, `/instruments`, `/bars`, `/indicators`, plus `POST /indicators/series` to compute one indicator series over the shared runtime.

See [apps/server/README.md]({{root}}apps/server/README.md) for every flag and the script directory layout; request and response shapes are typed in `apps/server/src/http/server.ts` and `apps/server/src/http/handlers.ts`.
