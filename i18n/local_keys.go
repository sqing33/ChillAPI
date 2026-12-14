package i18n

// 本地补丁：上游 i18n keys 未包含的本地提示键
const (
MsgAuthNotLoggedIn           = "auth.not_logged_in"
	MsgAuthAccessTokenInvalid    = "auth.access_token_invalid"
	MsgAuthUserInfoInvalid       = "auth.user_info_invalid"
	MsgAuthInsufficientPrivilege = "auth.insufficient_privilege"
	MsgDistributorInvalidMidjourney            = "distributor.invalid_midjourney_request"
)

// 本地补丁：品牌资源上传提示（上游 i18n 未收录 branding 键）
const (
	MsgBrandingTooLarge    = "branding.too_large"
	MsgBrandingInvalidFile = "branding.invalid_file"
)

// 本地补丁：令牌分组管理与通用参数校验（上游 i18n 未收录）
const (
	MsgInvalidId              = "common.invalid_id"
	MsgInvalidParams          = "common.invalid_params"
	MsgTokenGroupNameEmpty    = "token_group.name_empty"
	MsgTokenGroupNameTooLong  = "token_group.name_too_long"
	MsgTokenGroupNameInvalid  = "token_group.name_invalid"
	MsgTokenGroupNameExists   = "token_group.name_exists"
	MsgTokenGroupNotFound     = "token_group.not_found"
)

// 本地补丁：用户会话、头像与访问令牌（上游 i18n 未收录）
const (
	MsgUserSessionSaveFailed   = "user.session_save_failed"
	MsgUserAvatarTooLarge      = "user.avatar_too_large"
	MsgUserAvatarInvalidFile   = "user.avatar_invalid_file"
	MsgUpdateSuccess           = "common.update_success"
	MsgUuidDuplicate           = "common.uuid_duplicate"
)
