# 脚本局部输入参数

脚本在 `onBar` 顶层通过 `const period = input.int(20, { min: 1 })` 声明参数；不再公开旧的 `inputs` 或 `params` 全局供脚本读写。

- 编译器 `compileScriptInputs` 以变量名作为稳定参数身份：将调用改写为 `__inputValue(name)` 读取，并在文件末尾输出 `__declareInput(name, kind, default, options)` 注册语句；配置只接受 `onBar` 顶层 `const` 声明，禁止在分支、循环、辅助函数中声明，默认值与选项必须为常量字面量（含受支持枚举成员）。
- 运行时 `__declareInput` 通过唯一的类型工厂（`input.int/float/bool/string/session/timeframe/detailTimeframe`）校验声明并写入 `QuickJSScriptDefinition.inputs`；`__inputValue` 在 `params` 无覆盖时回退默认值。空行情注册时也能生成完整参数面板，无需执行 `onBar`。
- 内部共享输入元数据供参数面板消费：`InputDef` / `IndicatorInputDef` 携带数值范围、步长、标题、下拉选项与 `periodInput`；默认值只保留在输入定义中。用户修改参数后重新计算时，局部变量读取宿主覆盖值。
- `input.string` 的 `options` 必须非空且包含默认值；`input.int` 默认值、范围与步长必须为整数；`input.timeframe` / `detailTimeframe` 只接受规范周期（`detailTimeframe` 另允许 `auto`）。
