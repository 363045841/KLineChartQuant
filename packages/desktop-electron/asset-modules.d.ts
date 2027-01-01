// Electron 主进程构建期资源模块声明；供根 tsconfig.app 检查主进程源码时解析 ?asset 导入。
declare module '*?asset' {
  const src: string
  export default src
}
