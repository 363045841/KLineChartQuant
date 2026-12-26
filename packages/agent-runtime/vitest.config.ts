import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'
import babel from 'vite-plugin-babel'
import { createCoreSourceAliases } from '../../scripts/core-source-aliases.mjs'

const coreSrc = fileURLToPath(new URL('../core/src', import.meta.url))

export default defineConfig({
  plugins: [
    babel({
      include: [/\/src\/.*\.tsx?$/],
      exclude: [/node_modules/],
      babelConfig: {
        babelrc: false,
        configFile: false,
        plugins: [
          ['@babel/plugin-proposal-decorators', { version: '2023-11' }],
          ['@babel/plugin-transform-typescript'],
        ],
      },
    }),
  ],
  test: {
    // 持久化 transform 缓存，跨 vitest 进程复用（Vitest 5+）
    fsModuleCache: true,
    environment: 'node',
    include: ['src/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json-summary'],
      include: ['src/**/*.ts'],
      exclude: ['src/**/*.d.ts', 'src/**/__tests__/**'],
    },
  },
  resolve: {
    // 测试直接指向 Core 源码，避免测试依赖 Core 的构建产物。
    alias: createCoreSourceAliases(coreSrc),
  },
})
