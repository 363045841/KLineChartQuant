# 发版流程指南

本文档说明如何发布 `@363045841yyt/klinechart`（Vue 产品包）的新版本。`packages/*` 下的其他包都是私有内联模块，随产品 tarball 一起打包，不单独发布到 npm。

## 概述

项目使用 GitHub Actions 自动发布流程：
- 推送版本 tag → 触发 workflow → 自动构建 → 发布到 npm → 创建 GitHub Release

## 前置条件

1. **确保代码已合并到 main 分支**
   - 所有功能代码已合并
   - CI 测试通过

2. **检查 npm 可信发布配置**
   - 在 npm 侧为产品包 `@363045841yyt/klinechart` 配置 Trusted Publisher（GitHub Actions，仓库 `363045841/KLineChartQuant`）
   - 发布 workflow 通过 OIDC 临时凭证认证，无需 `NPM_TOKEN`

## 发版步骤

### 1. 更新版本号

版本只有一个真源：`packages/vue/package.json` 的 `version`。桌面安装包与运行时 `VERSION` / `CORE_VERSION` 都从它派生，没有第二处需要同步：

```json
{
  "version": "0.12.0"
}
```

### 2. 编写 Release 日志（可选）

发布前可用 `update-version` skill（或手动）生成 `docs/release/<tag>.md`（如 `docs/release/v0.12.0.md`），作为 GitHub Release 的日志内容。若未提供，CI 将回退为自动生成。

### 3. 提交版本更新

```bash
git add packages docs/release/v0.12.0.md
git commit -m "chore(release): v0.12.0"
```

### 4. 创建并推送 Tag

```bash
# 创建 tag
git tag v0.12.0

# 推送 tag 到 GitHub（触发发布流程）
git push origin v0.12.0
```

## CI/CD 流程说明

推送 tag 后，`.github/workflows/release.yml` 会自动执行以下步骤：

### 阶段 1: 环境准备
- 检出代码（包含完整 git 历史）
- 设置 pnpm 和 Node.js 环境
- 安装依赖

### 阶段 2: 构建

按 workspace 依赖顺序构建全部内联包：

```bash
pnpm build:packages
```

### 阶段 3: 打包并发布到 npm

发布阶段不再重新构建，也不改写工作区清单。先用 `packages/vue/package.json` 生成产品 tarball（内部包已在构建时内联进 `dist`），再由 npm 完成 OIDC 可信发布与 provenance：

```bash
pnpm pack:product
pnpm test:product
node scripts/publish-product.mjs
```

`pack-product.mjs` 会拒绝与 `v<产品版本>` 不一致的 tag，也会拒绝依赖未发布内部包的产品清单。

> 不要直接 `pnpm publish` / `npm publish` workspace 包：内部包都是 `private: true`，只有 Vue 产品 tarball 会发布；`pnpm publish` 自 pnpm 11 起是原生实现，尚不支持 npm OIDC 可信发布。

### 阶段 4: 生成 Release Notes

优先使用仓库内的 `docs/release/<tag>.md`（与 tag 同 commit 提交）。若该文件不存在，脚本会自动分析 git log，按以下分类整理提交：

| 分类 | 匹配规则 |
|------|----------|
| 🚀 Performance | 提交以 `perf` 开头 |
| ✨ Features | 提交以 `feat` 开头 |
| 🐛 Fixes | 提交以 `fix` 开头 |
| 🏗️ Architecture | 包含架构关键词（renderer, plugin, overlay 等）的 refactor 或其他提交 |
| 🔧 Improvements | 其他所有提交 |

### 阶段 5: 创建 GitHub Release

- 如果 release 已存在则更新
- 否则创建新的 release
- 使用生成的 release notes

## 夜间构建

`nightly.yml` 每天 02:00（Asia/Shanghai，cron 用 UTC 写成 `0 18 * * *`）从默认分支最新提交打桌面安装包与 Android APK，
替换同一份滚动预发布 `nightly`（`https://github.com/363045841/KLineChartQuant/releases/tag/nightly`）：不会创建新的版本 tag，也不发布 npm。

- 产物：Windows NSIS、Linux AppImage、macOS 13+ 的 x64 / arm64 DMG（未签名未公证），以及 `KCQ-<版本>-android.apk`（使用固定 release keystore 签名，包名 `com.nebutra.kcq.nightly`，可与正式版共存）。
- 版本号：`<产品版本>-nightly.<上海日期>.<短 sha>`，桌面与 Android 共用同一 `nightly-version` 算法，只在 CI 检出副本里写入，不提交。
- 提交没变化时跳过构建；`workflow_dispatch` 可手动指定平台与是否构建 Android，勾选 `force` 强制重跑；
  手动只选部分平台或关闭 Android 时只产出 artifact，不替换夜间包。
- 四个桌面平台加 Android 全部成功才替换夜间包：任一平台构建失败时，上一版夜间包保持不动。
- `nightly-retry.yml` 兜底基础设施失败：只有失败 job 从未拿到 runner（steps 为空）时才自动
  `rerun --failed`，最多两次；真实构建失败不重试。
- 每夜构建同时是打包链路的冒烟测试；workflow artifact 保留 3 天。

正式 Release 的 `android-release` job 在 npm 发布与 GitHub Release 创建后构建签名正式版 APK，并上传到对应 tag 的
GitHub Release。Android 发布构建通过 `.github/actions/build-android` 完成，需要以下仓库 Secrets：

- `ANDROID_KEYSTORE_BASE64`：PKCS12 keystore 的 base64
- `ANDROID_KEYSTORE_PASSWORD`
- `ANDROID_KEY_ALIAS`
- `ANDROID_KEY_PASSWORD`

keystore 与密码只保存在本地安全目录和 GitHub Secrets，不提交仓库；丢失签名会导致已安装用户无法升级。

## 版本号规范

本项目使用 [Semantic Versioning](https://semver.org/lang/zh-CN/)：

- **MAJOR**: 不兼容的 API 修改（如 0.11.x → 1.0.0）
- **MINOR**: 向下兼容的功能新增（如 0.11.2 → 0.12.0）
- **PATCH**: 向下兼容的问题修复（如 0.11.1 → 0.11.2）

### 预发布版本

如需发布 alpha/beta 版本：

```json
{
  "version": "0.12.0-alpha.1"
}
```

## 验证发布

发布后检查以下事项：

1. **GitHub Actions 状态**
   - 访问 https://github.com/363045841/KLineChartQuant/actions
   - 确认 workflow 运行成功

2. **npm 包版本**
   - https://www.npmjs.com/package/@363045841yyt/klinechart

3. **GitHub Release**
   - https://github.com/363045841/KLineChartQuant/releases

## 故障排查

### Workflow 失败

**OIDC 可信发布失败：**
```
npm error 404 Not Found - PUT ... / EOTP / ENEEDAUTH
```
解决：确认 npm 侧已为产品包配置 Trusted Publisher，且 workflow 具备 `id-token: write` 权限（npm >= 11.5.1）

**包名已存在：**
```
npm ERR! 403 Forbidden
```
解决：检查版本号是否已发布，不能重复发布同一版本

**构建失败：**
检查构建日志，确保 TypeScript 编译通过

### 本地修复后重新发布

如果 workflow 失败需要重新发布：

1. 修复问题
2. 删除本地和远程 tag：
   ```bash
   git tag -d v0.12.0
   git push origin --delete v0.12.0
   ```
3. 重新创建并推送 tag

## 相关文件

- `.github/workflows/release.yml` - npm 发布与桌面/Android 正式产物 workflow（OIDC 可信发布）
- `.github/workflows/nightly.yml` - 每夜桌面安装包与 Android APK（滚动 `nightly` 预发布）
- `.github/workflows/nightly-retry.yml` - 夜间构建的 runner 排队失败自动重试
- `.github/workflows/desktop.yml` - 手动桌面安装包（产物走 artifact）
- `.github/actions/build-desktop` - 桌面安装包的共用构建步骤
- `.github/actions/build-android` - Android APK 的共用构建、检查与签名步骤
- `.github/workflows/publish-github-packages.yml` - GitHub Packages 镜像发布 workflow
- `packages/vue/package.json` - 产品清单与唯一版本真源（唯一发布包）
- `scripts/nightly-version.mjs` - 共享夜间版本算法（桌面与 Android）
- `scripts/product-version.mjs` - 读取产品版本的共享入口（桌面打包、夜间版本）
