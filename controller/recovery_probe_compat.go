package controller

import (
	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/model"
)

// 本地补丁：被动恢复时挑选要探测的已禁用 key（最早禁用优先）。
// 单 key 渠道或全部 key 健康时返回 nil。
func selectRecoveryProbeKeyIndex(channel *model.Channel) *int {
	if channel == nil || !channel.ChannelInfo.IsMultiKey {
		return nil
	}
	selected := -1
	var selectedTime int64
	for idx := range channel.GetKeys() {
		if channel.ChannelInfo.MultiKeyStatusList[idx] != common.ChannelStatusAutoDisabled {
			continue
		}
		disabledAt := channel.ChannelInfo.MultiKeyDisabledTime[idx]
		if selected < 0 || disabledAt < selectedTime {
			selected = idx
			selectedTime = disabledAt
		}
	}
	if selected < 0 {
		return nil
	}
	return &selected
}
