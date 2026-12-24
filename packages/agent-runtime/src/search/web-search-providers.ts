/** 网络搜索提供商目录：宿主、设置迁移与工具装配共享同一份提供商定义。 */
import { EXA_WEB_SEARCH_PROVIDER } from './impl/exa-web-search-provider.js'

export { EXA_WEB_SEARCH_PROVIDER }
export const WEB_SEARCH_PROVIDERS = [EXA_WEB_SEARCH_PROVIDER] as const
/** 旧版单提供商文档默认归属的提供商 id。 */
export const LEGACY_WEB_SEARCH_PROVIDER_ID = EXA_WEB_SEARCH_PROVIDER.id
