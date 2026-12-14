package constant

// 本地补丁：用户角色上下文键（上游已移除，本地缓存/中间件仍使用）
const ContextKeyUserRole ContextKey = "user_role"

// 本地补丁：多密钥渠道强制指定 Key 的上下文键
const ContextKeyChannelForceKeyIndex ContextKey = "channel_force_key_index"
