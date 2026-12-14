package common

import "strings"

// 本地补丁：分组默认值（上游 common 已移除，本地 setting 仍依赖）
const DefaultRootGroup = "Admin"
const DefaultUserGroup = "User"

// 本地补丁：无限额度分组默认值
const DefaultUnlimitedGroup = "Free"

// 本地补丁：渠道重试常量（上游 common 已移除）
var ChannelRetryTimes = 3
var ChannelRetrySlowFailSeconds = 120
var ChannelRetrySlowFailCount = 2

// 本地补丁：用户会话空闲超时（上游 common/constants.go 已移除）
const DefaultUserSessionIdleTimeoutSeconds = 0

var UserSessionIdleTimeoutSeconds = int64(DefaultUserSessionIdleTimeoutSeconds)

// 本地补丁：OpenAI 文本模型识别（上游已移除，本地 token 估算仍依赖）
var OpenAITextModels = []string{
	"gpt-",
	"o1",
	"o3",
	"o4",
	"chatgpt",
}

func IsOpenAITextModel(modelName string) bool {
	modelName = strings.ToLower(modelName)
	for _, m := range OpenAITextModels {
		if strings.Contains(modelName, m) {
			return true
		}
	}
	return false
}
