# klinechart-server

Node 宿主复用浏览器的行情、定义、脚本执行、计算和警报模块。进程拥有一份运行时，使用 Node EventSource、`worker_threads`、脚本文件和 `node:sqlite`。

## 构建与启动

要求 Node 26。

```bash
pnpm --filter @363045841yyt/klinechart-server... build
node apps/server/dist/main.js --port=8787 --db=./data/state.db --scripts=./data/scripts --workers=4 --sources=gotdx,binance --max-logs=1000
```

参数全部必填。数据库的父目录需提前创建。`--workers` 是执行线程数，另有一条编译线程。`--sources` 只启用指定的内置数据源。`--max-logs` 是触发记录的全局滚动窗口，写满后丢弃最旧记录。

服务监听 `127.0.0.1`，开放 `GET /health`、`GET /rules` 和 `GET /triggers`。警报规则与触发记录分别存放在两张 SQLite 表里，触发记录只追加，超过 `--max-logs` 时丢弃最旧一条。外部投递渠道可订阅 `AlertService` 的通知。

```bash
pnpm --filter @363045841yyt/klinechart-server test:node
```

验收从构建产物加载服务与实际 Worker，检查 Node 模块边界，并验证保存的规则在延迟探测后从 SSE 接收数据、触发、落库和恢复。
