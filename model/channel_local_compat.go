package model

import (
	"fmt"

	"github.com/QuantumNous/new-api/relaykit/types"
)

// 本地补丁：多密钥渠道按索引取 key（上游 model/channel.go 未保留）。
// 索引越界返回不可重试错误，避免把配置问题当成上游故障反复重试。
func (channel *Channel) GetKeyByIndex(index int) (string, int, *types.NewAPIError) {
	keys := channel.GetKeys()
	if index < 0 || index >= len(keys) {
		return "", 0, types.NewError(
			fmt.Errorf("key index %d out of range for channel %d", index, channel.Id),
			types.ErrorCodeGetChannelFailed,
			types.ErrOptionWithSkipRetry(),
		)
	}
	return keys[index], index, nil
}

// 本地补丁：自动测试开关（未设置视为开启）。
func (channel *Channel) GetAutoTest() bool {
	if channel.AutoTest == nil {
		return true
	}
	return *channel.AutoTest == 1
}
