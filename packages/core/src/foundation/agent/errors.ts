/** 工具参数未通过 schema 校验，与领域错误和程序异常明确区分。 */
import { GENERIC_ERROR_CODES } from '../../errors.js'

export class ToolInputValidationError extends TypeError {
  /** 跨运行时边界保留的稳定分类，复用 core 的错误码常量。 */
  readonly code: typeof GENERIC_ERROR_CODES.INVALID_ARGUMENTS =
    GENERIC_ERROR_CODES.INVALID_ARGUMENTS

  constructor(message: string) {
    super(message)
    this.name = 'ToolInputValidationError'
  }
}
