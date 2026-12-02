import { fileURLToPath } from 'node:url'
import { mergeConfig, defineConfig, configDefaults } from 'vitest/config'
import viteConfig from './vite.config.ts'

export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      // 持久化 transform 缓存，跨 vitest 进程复用（Vitest 5+），默认落在 workspace 根的 node_modules 下
      fsModuleCache: true,
      environment: 'jsdom',
      passWithNoTests: true,
      exclude: [
        ...configDefaults.exclude,
        'e2e/**',
        '**/*.integration.test.ts',
        // scripts 下的用例是 node:test 文件，由 `pnpm test:scripts`
        // 通过 `node --test` 运行；vitest 收集它们会因为找不到 vitest 套件而失败。
        'scripts/**',
        // Node 宿主（apps/server）同样使用 node:test，由 `test:node` 运行。
        'apps/**',
        // Sub-packages have their own vitest configs (jsdom for React/Vue,
        // node for core/Angular) and per-package `@klinechart-quant/core`
        // aliases. Running them under the root config would fail to resolve
        // the workspace package. Use `pnpm -r test` to fan out across packages.
        'packages/**',
      ],
      root: fileURLToPath(new URL('./', import.meta.url)),
      env: {
        VITE_BAOSTOCK_API_BASE_URL: 'http://127.0.0.1:8000',
      },
    },
  }),
)
