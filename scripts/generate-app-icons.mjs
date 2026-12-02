/**
 * 应用图标生成：把规范品牌 SVG 渲染成 Electron 与 Expo Mobile 所需的多尺寸位图容器。
 *
 * 事实来源：
 * - Desktop: packages/vue/src/workspace/assets/kcq-logo.svg（与 docs/brand/canonical/kcq-app-icon.svg 保持一致）
 * - Mobile:  docs/brand/canonical/kcq-app-icon-fullbleed.svg / kcq-symbol-dark.svg / kcq-favicon.svg
 */

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const repoRoot = fileURLToPath(new URL('..', import.meta.url))
const brandSvgPath = path.join(repoRoot, 'packages/vue/src/workspace/assets/kcq-logo.svg')
const fullbleedSvgPath = path.join(repoRoot, 'docs/brand/canonical/kcq-app-icon-fullbleed.svg')
const faviconSvgPath = path.join(repoRoot, 'docs/brand/canonical/kcq-favicon.svg')

const desktopBuildDir = path.join(repoRoot, 'packages/desktop-electron/build')
const mobileAssetsDir = path.join(repoRoot, 'packages/mobile/assets')

/** 光栅化的中间画布尺寸：一次性高分辨率渲染，再按需降采样，得到稳定的抗锯齿边缘。 */
const RASTER_SIZE = 1024

const ICO_SIZES = [16, 24, 32, 48, 64, 128, 256]
/** ICNS 条目型号：icp4/icp5 为 16/32 基础尺寸，ic07-ic10 为 128-1024，ic11-ic14 为 @2x。 */
const ICNS_ENTRIES = [
  { type: 'icp4', size: 16 },
  { type: 'ic11', size: 32 },
  { type: 'icp5', size: 32 },
  { type: 'ic12', size: 64 },
  { type: 'ic07', size: 128 },
  { type: 'ic13', size: 256 },
  { type: 'ic08', size: 256 },
  { type: 'ic09', size: 512 },
  { type: 'ic14', size: 512 },
  { type: 'ic10', size: 1024 },
]

const brandSvg = readFileSync(brandSvgPath, 'utf8')
const fullbleedSvg = readFileSync(fullbleedSvgPath, 'utf8')
const faviconSvg = readFileSync(faviconSvgPath, 'utf8')

const desktopMasterRaster = await sharp(Buffer.from(brandSvg))
  .resize(RASTER_SIZE, RASTER_SIZE, {
    fit: 'contain',
    background: { r: 0, g: 0, b: 0, alpha: 0 },
  })
  .png()
  .toBuffer()

/**
 * 把 Desktop 品牌主画布降采样到指定边长的 PNG 位图。
 *
 * @param size 目标边长（像素）
 * @returns PNG 数据
 */
async function renderDesktopPng(size) {
  if (size === RASTER_SIZE) return desktopMasterRaster
  return sharp(desktopMasterRaster).resize(size, size, { kernel: 'lanczos3' }).png().toBuffer()
}

/**
 * 组装 ICO 容器；每帧使用 PNG 负载，Windows Vista 起的 ico 解析器均支持。
 *
 * @param frames 尺寸与 PNG 数据，按尺寸升序给出
 * @returns 完整 ICO 文件内容
 */
function buildIco(frames) {
  const header = Buffer.alloc(6)
  header.writeUInt16LE(0, 0)
  header.writeUInt16LE(1, 2)
  header.writeUInt16LE(frames.length, 4)

  const directory = Buffer.alloc(16 * frames.length)
  let offset = header.length + directory.length
  frames.forEach(({ size, png }, index) => {
    const entry = index * 16
    // 256 在目录项里用 0 表示，因为宽高字段只有一个字节。
    directory.writeUInt8(size >= 256 ? 0 : size, entry)
    directory.writeUInt8(size >= 256 ? 0 : size, entry + 1)
    directory.writeUInt8(0, entry + 2)
    directory.writeUInt8(0, entry + 3)
    directory.writeUInt16LE(1, entry + 4)
    directory.writeUInt16LE(32, entry + 6)
    directory.writeUInt32LE(png.length, entry + 8)
    directory.writeUInt32LE(offset, entry + 12)
    offset += png.length
  })

  return Buffer.concat([header, directory, ...frames.map((frame) => frame.png)])
}

/**
 * 组装 ICNS 容器；PNG 负载自 macOS 10.7 起被原生支持，无需转换 TIFF/BMP。
 *
 * @param entries 条目型号与 PNG 数据
 * @returns 完整 ICNS 文件内容
 */
function buildIcns(entries) {
  const chunks = entries.map(({ type, png }) => {
    const header = Buffer.alloc(8)
    header.write(type, 0, 4, 'ascii')
    header.writeUInt32BE(png.length + 8, 4)
    return Buffer.concat([header, png])
  })
  const total = 8 + chunks.reduce((sum, chunk) => sum + chunk.length, 0)
  const fileHeader = Buffer.alloc(8)
  fileHeader.write('icns', 0, 4, 'ascii')
  fileHeader.writeUInt32BE(total, 4)
  return Buffer.concat([fileHeader, ...chunks])
}

// ── Desktop (Electron) ──────────────────────────────────────────────
mkdirSync(desktopBuildDir, { recursive: true })

const icoFrames = []
for (const size of ICO_SIZES) icoFrames.push({ size, png: await renderDesktopPng(size) })
const icnsEntries = []
for (const entry of ICNS_ENTRIES)
  icnsEntries.push({ type: entry.type, png: await renderDesktopPng(entry.size) })

writeFileSync(path.join(desktopBuildDir, 'icon.png'), await renderDesktopPng(1024))
writeFileSync(path.join(desktopBuildDir, 'icon.ico'), buildIco(icoFrames))
writeFileSync(path.join(desktopBuildDir, 'icon.icns'), buildIcns(icnsEntries))

console.log(`desktop icon.png  1024x1024`)
console.log(`desktop icon.ico  ${ICO_SIZES.join(', ')}`)
console.log(
  `desktop icon.icns ${ICNS_ENTRIES.map((entry) => `${entry.type}:${entry.size}`).join(', ')}`,
)

// ── Mobile (Expo iOS & Android Adaptive) ────────────────────────────
mkdirSync(mobileAssetsDir, { recursive: true })

// 1024x1024 opaque RGB iOS / store icon (full-bleed Optical Axis)
const mobileIconRgb = await sharp(Buffer.from(fullbleedSvg))
  .resize(1024, 1024)
  .flatten({ background: '#07080B' })
  .png()
  .toBuffer()
writeFileSync(path.join(mobileAssetsDir, 'icon.png'), mobileIconRgb)

// 1024x1024 splash icon (Optical Axis centered squircle on transparent ground)
writeFileSync(path.join(mobileAssetsDir, 'splash-icon.png'), desktopMasterRaster)

// 48x48 web favicon
const mobileFavicon = await sharp(Buffer.from(faviconSvg)).resize(48, 48).png().toBuffer()
writeFileSync(path.join(mobileAssetsDir, 'favicon.png'), mobileFavicon)

// 512x512 Android Adaptive Background (纯色烟熏黑底，不带光轴与高光，前景层负责 Candle-Chevron K)
const androidBgSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <rect width="512" height="512" fill="#0B0D12"/>
</svg>`
const androidBgPng = await sharp(Buffer.from(androidBgSvg)).png().toBuffer()
writeFileSync(path.join(mobileAssetsDir, 'android-icon-background.png'), androidBgPng)

const CANONICAL_SYMBOL_D =
  'M46 16H78V66H112V190H78V240H46V190H12V66H46ZM180 16H244L178 128L244 240H180L128 152V104Z'

// 512x512 Android Adaptive Foreground (pure white Candle-Chevron K centered inside safe 66% circle)
const androidFgSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <g transform="translate(139 134) scale(0.953125)">
    <path fill="#FFFFFF" d="${CANONICAL_SYMBOL_D}"/>
  </g>
</svg>`
const androidFgPng = await sharp(Buffer.from(androidFgSvg)).resize(512, 512).png().toBuffer()
writeFileSync(path.join(mobileAssetsDir, 'android-icon-foreground.png'), androidFgPng)

// 432x432 Android Monochrome Adaptive Icon (pure white silhouette on transparent ground)
const androidMonoSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 432 432" width="432" height="432">
  <g transform="translate(116 112) scale(0.8125)">
    <path fill="#FFFFFF" d="${CANONICAL_SYMBOL_D}"/>
  </g>
</svg>`
const androidMonoPng = await sharp(Buffer.from(androidMonoSvg)).resize(432, 432).png().toBuffer()
writeFileSync(path.join(mobileAssetsDir, 'android-icon-monochrome.png'), androidMonoPng)

console.log(
  'mobile assets     icon.png (1024), splash-icon.png (1024), favicon.png (48), android-{bg,fg,mono}.png',
)
