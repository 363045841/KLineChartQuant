/**
 * Agent 宿主 Worker 入口：浏览器多标签共享时运行在 SharedWorker，
 * WebView 等没有 SharedWorker 的环境运行在 DedicatedWorker。
 * 图片处理器使用 Pi 的 WASM 实现，WASM 文件由构建产物同源提供。
 */

import { startBrowserAgentHost } from '@363045841yyt/klinechart-agent-runtime/browser-host'
import { createPiImages } from '@earendil-works/pi-durable/images/pi-images'
import piImagesWasmUrl from '@earendil-works/pi-images/pi-images.wasm?url'

const imageProcessor = createPiImages(WebAssembly.compileStreaming(fetch(piImagesWasmUrl)))
startBrowserAgentHost({ imageProcessor })
